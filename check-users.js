require('dotenv').config();
const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema({
    username: String,
    email: String,
    role: String,
    lastActive: Date,
    status: String,
    lastNotified: Date,
    reminderCount: Number
});

const User = mongoose.model('User', userSchema);

async function checkUsers() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to MongoDB\n');

        const users = await User.find({}).select('-password');
        
        console.log('Current Users Status:');
        console.log('===================\n');
        
        users.forEach(user => {
            const lastActiveTime = user.lastActive ? Math.floor((Date.now() - user.lastActive) / (1000 * 60 * 60 * 24)) : 'Never';
            
            console.log(`Username: ${user.username}`);
            console.log(`Role: ${user.role}`);
            console.log(`Status: ${user.status}`);
            console.log(`Last Active: ${user.lastActive ? user.lastActive.toLocaleString() : 'Never'}`);
            console.log(`Days Since Activity: ${typeof lastActiveTime === 'number' ? lastActiveTime + ' days' : lastActiveTime}`);
            console.log('-------------------\n');
        });

        await mongoose.disconnect();
    } catch (error) {
        console.error('Error:', error);
    }
}

checkUsers();
