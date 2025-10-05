require('dotenv').config();
const mongoose = require('mongoose');
const { Schema } = mongoose;

// User Schema (copied from server.js)
const userSchema = new Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["manager", "worker"], default: "worker" },
    createdAt: { type: Date, default: Date.now },
    lastActive: { type: Date, default: Date.now },
    status: { type: String, enum: ["active", "warning", "inactive"], default: "active" },
    lastNotified: { type: Date },
    reminderCount: { type: Number, default: 0 }
});

const User = mongoose.model('User', userSchema);

async function setupTestUsers() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to MongoDB');

        // Clear existing users
        await User.deleteMany({});
        console.log('Cleared existing users');

        // Create manager (active)
        const manager = new User({
            username: 'manager',
            email: 'manager@example.com',
            password: '$2b$10$r1FUQ6cEERzRaBvnkBLRBOJ3LDZeKmQvd0tfYuNdguJWDDEeQGQ5C',
            role: 'manager',
            lastActive: new Date()
        });
        await manager.save();
        console.log('Created manager user');

        // Create worker1 (active)
        const worker1 = new User({
            username: 'worker1',
            email: 'worker1@example.com',
            password: '$2b$10$rkwdF.VI6/58C7nDueyx0OaNC2bj0Bkj1LS5pEi.T/tIMHuIEuAbm',
            role: 'worker',
            lastActive: new Date()
        });
        await worker1.save();
        console.log('Created worker1 (active)');

        // Create worker2 (inactive for 6 days)
        const worker2 = new User({
            username: 'worker2',
            email: 'worker2@example.com',
            password: '$2b$10$n8eCaH5xnJX6QHbvkoOZWOmg2J3lioUvvGwkxICx3UU3WVLsYxBnm',
            role: 'worker',
            lastActive: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // 6 days ago
            status: 'warning'
        });
        await worker2.save();
        console.log('Created worker2 (inactive)');

        console.log('\nTest users created successfully!');
        console.log('\nLogin credentials:');
        console.log('Manager: manager / manager123');
        console.log('Worker1: worker1 / worker123');
        console.log('Worker2: worker2 / worker456');

        await mongoose.disconnect();
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

setupTestUsers();
