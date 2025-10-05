const bcrypt = require('bcrypt');

async function generateHashes() {
    const manager = await bcrypt.hash('manager123', 10);
    const worker1 = await bcrypt.hash('worker123', 10);
    const worker2 = await bcrypt.hash('worker456', 10);

    console.log('Manager password hash:', manager);
    console.log('Worker1 password hash:', worker1);
    console.log('Worker2 password hash:', worker2);
}

generateHashes().catch(console.error);
