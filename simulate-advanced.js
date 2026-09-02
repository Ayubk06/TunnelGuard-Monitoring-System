// ============================================================
//   TUNNELGUARD — simulate-advanced.js  v2.1 FIXED
//   FIX: guaranteed scenario rotation (no random repeat bias)
// ============================================================
const axios = require('axios');
const SERVER = 'http://localhost:3000';

class TunnelSimulator {
  constructor() {
    this.step = 0;
    // FIX: use a shuffled queue instead of Math.random() pick
    // This guarantees every scenario appears before any repeats
    this.queue = [];
    this.scenarioIndex = 0;
  }

  // Returns scenarios in a guaranteed rotating order
  nextScenario() {
    if (this.scenarioIndex >= this.queue.length) {
      // Shuffle a fresh deck of all 4 scenarios
      this.queue = ['normal', 'warning', 'danger', 'recovery']
        .sort(() => Math.random() - 0.5);
      this.scenarioIndex = 0;
    }
    return this.queue[this.scenarioIndex++];
  }

  generateData() {
    this.step++;

    // Advance scenario every 8 steps
    if (this.step % 8 === 0) {
      this.currentScenario = this.nextScenario();
    }
    if (!this.currentScenario) this.currentScenario = 'normal';

    const data = { zone: 'Tunnel A' };

    switch (this.currentScenario) {
      case 'normal':
        data.temperature = 24 + (Math.random() * 3);
        data.gas         = 40 + (Math.random() * 20);
        data.water_level = 115 + (Math.random() * 10);
        break;
      case 'warning':
        data.temperature = 36 + (Math.random() * 3);
        data.gas         = 175 + (Math.random() * 20);
        data.water_level = 150 + (Math.random() * 15);
        break;
      case 'danger':
        data.temperature = 42 + (Math.random() * 3);
        data.gas         = 230 + (Math.random() * 30);
        data.water_level = 170 + (Math.random() * 20);
        break;
      case 'recovery':
        data.temperature = 28 + (Math.random() * 4);
        data.gas         = 90 + (Math.random() * 30);
        data.water_level = 130 + (Math.random() * 10);
        break;
    }

    data.temperature = parseFloat(data.temperature.toFixed(1));
    data.gas         = Math.round(data.gas);
    data.water_level = Math.round(data.water_level);

    return data;
  }

  async sendData() {
    const data = this.generateData();
    try {
      await axios.post(`${SERVER}/api/data`, data);
      console.log(`📡 [${(this.currentScenario||'normal').toUpperCase().padEnd(8)}] Temp:${data.temperature}°C  Gas:${data.gas}ppm  Water:${data.water_level}cm`);
    } catch (err) {
      console.log('⚠️  Server not responding yet, trying again...');
    }
  }

  start() {
    console.log('🤖 Tunnel Simulator STARTED (fixed rotation)');
    console.log('➡️  Sending data every 3 seconds...\n');
    this.sendData(); // Send immediately
    setInterval(() => this.sendData(), 3000);
  }
}

new TunnelSimulator().start();