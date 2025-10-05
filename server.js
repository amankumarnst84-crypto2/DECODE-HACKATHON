// server.js - Final Version 🚀

require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const path = require("path");
const nodemailer = require("nodemailer");

const app = express();
const PORT = process.env.PORT || 3000;

// Email Configuration
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: false,
  auth: {
    user: process.env.EMAIL,
    pass: process.env.EMAIL_PASSWORD
  }
});

// Activity Constants for Fast Testing
const INACTIVITY_THRESHOLD = 4 * 60 * 1000; // 4 minutes
const WARNING_THRESHOLD = 0; // Send warning immediately

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cors());
app.use(express.static(path.join(__dirname)));

// Activity Tracking Middleware
const trackActivity = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      await User.findByIdAndUpdate(decoded.id, {
        lastActive: new Date(),
        $set: { status: "active" }
      });
    }
  } catch (err) {
    console.error("Activity tracking error:", err);
  }
  next();
};

// Apply activity tracking to all routes except auth
app.use((req, res, next) => {
  if (!req.path.startsWith("/signin") && !req.path.startsWith("/signup")) {
    return trackActivity(req, res, next);
  }
  next();
});

// ===================
// 1. Database Setup
// ===================
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Error:", err.message));

// ===================
// 2. User Schema
// ===================
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email:    { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role:     { type: String, enum: ["manager", "worker"], default: "worker" },
  createdAt: { type: Date, default: Date.now },
  lastActive: { type: Date, default: Date.now },
  status: { type: String, enum: ["active", "warning", "inactive"], default: "active" },
  lastNotified: { type: Date },
  reminderCount: { type: Number, default: 0 }
});

const User = mongoose.model("User", userSchema);

// ===================
// 3. Routes - Pages
// ===================

// Serve static pages
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "login.html")));
app.get("/login", (req, res) => res.sendFile(path.join(__dirname, "login.html")));
app.get("/explorer", (req, res) => res.sendFile(path.join(__dirname, "sou.html")));
app.get("/issues", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/pulls", (req, res) => res.sendFile(path.join(__dirname, "pull.html")));
app.get("/analytics", (req, res) => res.sendFile(path.join(__dirname, "any.html")));
app.get("/status", (req, res) => res.sendFile(path.join(__dirname, "sta.html")));
app.get("/contributors", (req, res) => res.sendFile(path.join(__dirname, "cont.html")));

// ===================
// 4. Auth: Signup
// ===================
app.post("/signup", async (req, res) => {
  try {
    const { username, email, password, confirm, role, captcha, captchanum1, captchanum2, captchaop } = req.body;

    // CAPTCHA Check
    const num1 = parseInt(captchanum1);
    const num2 = parseInt(captchanum2);
    const expectedAnswer = captchaop === "+" ? num1 + num2 : num1 - num2;
    if (parseInt(captcha) !== expectedAnswer) {
      return res.status(400).send("CAPTCHA_FAIL");
    }

    // Password Match
    if (password !== confirm) return res.status(400).send("PASSWORD_MISMATCH");

    // Check user exists
    const existing = await User.findOne({ $or: [{ username }, { email }] });
    if (existing) return res.status(409).send("USER_EXISTS");

    // Hash password
    const hashed = await bcrypt.hash(password, 10);

    // Save user
    const user = new User({ username, email, password: hashed, role: role || "worker" });
    await user.save();

    console.log(`✅ New user signed up: ${username}`);
    res.status(201).send("SIGNUP_SUCCESS");
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).send("SERVER_ERROR");
  }
});

// ===================
// 5. Auth: Signin
// ===================
app.post("/signin", async (req, res) => {
  try {
    const { username, password, captcha, captchanum1, captchanum2, captchaop } = req.body;

    // CAPTCHA check
    const num1 = parseInt(captchanum1);
    const num2 = parseInt(captchanum2);
    const expectedAnswer = captchaop === "+" ? num1 + num2 : num1 - num2;
    if (parseInt(captcha) !== expectedAnswer) {
      return res.status(400).send("CAPTCHA_FAIL");
    }

    // Find user by username or email
    const user = await User.findOne({
      $or: [{ username }, { email: username }],
    });
    if (!user) return res.status(401).send("INVALID_CREDENTIALS");

    // Compare password
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).send("INVALID_CREDENTIALS");

    // Create JWT Token
    const token = jwt.sign(
      { id: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.status(200).json({
      status: "success",
      redirect: "/explorer",
      token,
      role: user.role,
    });
  } catch (err) {
    console.error("Signin error:", err);
    res.status(500).send("SERVER_ERROR");
  }
});

// ===================
// 6. Protected Example Route
// ===================
app.get("/api/userinfo", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).send("NO_TOKEN");

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) return res.status(404).send("USER_NOT_FOUND");

    res.json({ user });
  } catch (err) {
    res.status(401).send("INVALID_TOKEN");
  }
});

// ===================
// 7. Activity Monitoring Routes
// ===================

// Check for inactive users
const checkInactiveUsers = async () => {
  const now = new Date();
  const users = await User.find({
    lastActive: { 
      $lt: new Date(now - WARNING_THRESHOLD)
    },
    status: { $ne: "inactive" }
  });

  for (const user of users) {
    const timeSinceActive = now.getTime() - user.lastActive.getTime();
    const shouldNotify = !user.lastNotified || 
      (now.getTime() - user.lastNotified.getTime() > 24 * 60 * 60 * 1000);

    if (shouldNotify) {
      if (timeSinceActive >= INACTIVITY_THRESHOLD) {
        // Send final warning
        await sendInactivityEmail(user, "inactive");
        user.status = "inactive";
      } else if (timeSinceActive >= WARNING_THRESHOLD) {
        // Send warning
        await sendInactivityEmail(user, "warning");
        user.status = "warning";
      }
      user.lastNotified = now;
      user.reminderCount++;
      await user.save();
    }
  }
};

const sendInactivityEmail = async (user, type) => {
  const subject = type === "warning" 
    ? "Action Required: Low Activity Warning"
    : "Final Notice: Project Inactivity";

  const body = type === "warning"
    ? `Hello ${user.username},\n\nWe noticed you haven't been active on the project recently. Are you still working on your assigned tasks? Do you need any help?\n\nPlease respond to this email or make a contribution within the next 48 hours to avoid being marked as inactive.\n\nBest regards,\nGitPhylax Team`
    : `Hello ${user.username},\n\nDue to extended inactivity on the project, this is your final notice. If we don't hear back from you within 24 hours, you will be removed from the project.\n\nIf you're experiencing any difficulties or need assistance, please respond immediately.\n\nBest regards,\nGitPhylax Team`;

  await transporter.sendMail({
    from: process.env.EMAIL,
    to: user.email,
    subject,
    text: body
  });
};

// Manual check endpoint (protected, manager only)
app.post("/api/check-inactive", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).send("NO_TOKEN");

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    
    if (!user || user.role !== "manager") {
      return res.status(403).send("UNAUTHORIZED");
    }

    await checkInactiveUsers();
    res.status(200).send("Check completed");
  } catch (err) {
    console.error("Check inactive users error:", err);
    res.status(500).send("SERVER_ERROR");
  }
});

// Remove inactive user (protected, manager only)
app.post("/api/remove-inactive/:userId", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).send("NO_TOKEN");

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const manager = await User.findById(decoded.id);
    
    if (!manager || manager.role !== "manager") {
      return res.status(403).send("UNAUTHORIZED");
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).send("USER_NOT_FOUND");
    if (user.status !== "inactive") {
      return res.status(400).send("USER_NOT_INACTIVE");
    }

    // Send removal email
    await transporter.sendMail({
      from: process.env.EMAIL,
      to: user.email,
      subject: "Project Access Removed",
      text: `Hello ${user.username},\n\nDue to extended inactivity and lack of response to our previous notifications, you have been removed from the project.\n\nIf you believe this was done in error or wish to rejoin the project in the future, please contact the project administrators.\n\nBest regards,\nGitPhylax Team`
    });

    // Remove user
    await User.findByIdAndDelete(user._id);
    res.status(200).send("User removed");
  } catch (err) {
    console.error("Remove inactive user error:", err);
    res.status(500).send("SERVER_ERROR");
  }
});

// Scheduled task to check inactive users (runs every 24 hours)
setInterval(checkInactiveUsers, 24 * 60 * 60 * 1000);

// ===================
// 8. Start Server
// ===================
app.listen(PORT, async () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`🔐 Login page: http://localhost:${PORT}/login`);
  
  // Immediately check worker2
  const worker2 = await User.findOne({ username: 'worker2' });
  if (worker2) {
    console.log('Sending initial check email to worker2...');
    await sendInactivityEmail(worker2, 'warning');
    worker2.lastNotified = new Date();
    worker2.status = 'warning';
    await worker2.save();
    
    // Schedule removal after 4 minutes
    setTimeout(async () => {
      const updatedWorker2 = await User.findOne({ username: 'worker2' });
      if (updatedWorker2 && updatedWorker2.status === 'warning') {
        console.log('No response received. Removing worker2...');
        await transporter.sendMail({
          from: process.env.EMAIL,
          to: updatedWorker2.email,
          subject: 'Project Access Removed',
          text: `Hello worker2,\n\nDue to inactivity and lack of response, you have been removed from the project.\n\nBest regards,\nGitPhylax Team`
        });
        //await User.deleteOne({ username: 'worker2' });
        console.log('worker2 has been removed.');
      }
    }, INACTIVITY_THRESHOLD);
  }
});
