import { Component } from '@angular/core';

interface MachineCapability {
  productId: string;
  uph: number;
}

interface Machine {
  machineId: string;
  name: string;
  capabilities: MachineCapability[];
}

interface Order {
  productId: string;
  targetQty: number;
}

interface ScheduledTask {
  productId: string;
  startTime: number;
  duration: number;
  endTime: number;
  quantity: number;
}

interface MachineSchedule {
  machineId: string;
  machineName: string;
  tasks: ScheduledTask[];
  totalWorkingHours: number;
}

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent {
  machines: Machine[] = [
    {
      "machineId": "M01",
      "name": "高效能 A 線",
      "capabilities": [
        { "productId": "P_BOLT", "uph": 120 },
        { "productId": "P_NUT", "uph": 200 }
      ]
    },
    {
      "machineId": "M02",
      "name": "標準 B 線",
      "capabilities": [
        { "productId": "P_BOLT", "uph": 80 },
        { "productId": "P_GEAR", "uph": 40 }
      ]
    }
  ];

  orders: Order[] = [
    { "productId": "P_BOLT", "targetQty": 500 },
    { "productId": "P_NUT", "targetQty": 300 },
    { "productId": "P_GEAR", "targetQty": 100 }
  ];

  schedules: MachineSchedule[] = [];
  unproducibleOrders: string[] = [];

  get makespan(): number {
    const endTimes = this.schedules.map(m => m.totalWorkingHours);
    return endTimes.length > 0 ? Math.max(...endTimes) : 0;
  }

  get avgUtilization(): number {
    const span = this.makespan;
    if (span === 0) return 0;
    const totalWorking = this.schedules.reduce((acc, m) => acc + m.totalWorkingHours, 0);
    return (totalWorking / (span * this.schedules.length)) * 100;
  }

  get timeScale(): number[] {
    const max = Math.ceil(this.makespan) + 1;
    return Array.from({ length: max }, (_, i) => i);
  }

  private colorMap: Record<string, string> = {
    'P_BOLT': '#6366f1',
    'P_NUT': '#f59e0b',
    'P_GEAR': '#10b981'
  };

  getProductColor(id: string): string {
    return this.colorMap[id] || '#94a3b8';
  }

  constructor() {
    this.calculateSchedule();
  }

  addMachine() {
    const id = `M0${this.machines.length + 1}`;
    this.machines = [...this.machines, { machineId: id, name: `新機台 ${id}`, capabilities: [] }];
  }

  removeMachine(i: number) { 
    this.machines = this.machines.filter((_, idx) => idx !== i); 
  }

  updateMachineField(mIdx: number, field: keyof Machine, val: string) {
    const m = [...this.machines];
    (m[mIdx] as any)[field] = val;
    this.machines = m;
  }

  addCap(mIdx: number) {
    const m = [...this.machines];
    m[mIdx].capabilities.push({ productId: 'NEW', uph: 100 });
    this.machines = m;
  }

  removeCap(mIdx: number, cIdx: number) {
    const m = [...this.machines];
    m[mIdx].capabilities.splice(cIdx, 1);
    this.machines = m;
  }

  updateCapField(mIdx: number, cIdx: number, field: keyof MachineCapability, val: any) {
    const m = [...this.machines];
    const cap = m[mIdx].capabilities[cIdx] as any;
    cap[field] = field === 'uph' ? Number(val) : val;
    this.machines = m;
  }

  addOrder() { 
    this.orders = [...this.orders, { productId: 'NEW', targetQty: 100 }]; 
  }
  removeOrder(i: number) { 
    this.orders = this.orders.filter((_, idx) => idx !== i); 
  }
  updateOrderField(oIdx: number, field: keyof Order, val: any) {
    const o = [...this.orders];
    const order = o[oIdx] as any;
    order[field] = field === 'targetQty' ? Number(val) : val;
    this.orders = o;
  }

  calculateSchedule() {
    const currentMachines = this.machines;
    const currentOrders = this.orders;

    const unproducible = currentOrders
      .filter(order => !currentMachines.some(m => m.capabilities.some(c => c.productId === order.productId && c.uph > 0)))
      .map(order => order.productId);
    
    this.unproducibleOrders = [...new Set(unproducible)];

    const machineStats = currentMachines.map(m => ({
      id: m.machineId,
      name: m.name,
      currentTime: 0,
      tasksMap: new Map<string, { qty: number; startTime: number }>()
    }));

    const producibleOrders = currentOrders.filter(o => !unproducible.includes(o.productId));
    const exclusiveOrders: Order[] = [];
    const sharedOrders: Order[] = [];

    producibleOrders.forEach(o => {
      const capableCount = currentMachines.filter(m => m.capabilities.some(c => c.productId === o.productId)).length;
      if (capableCount === 1) exclusiveOrders.push(o);
      else sharedOrders.push(o);
    });

    exclusiveOrders.forEach(order => {
      const mIdx = currentMachines.findIndex(m => m.capabilities.some(c => c.productId === order.productId));
      if (mIdx === -1) return;
      
      const m = machineStats[mIdx];
      const cap = currentMachines[mIdx].capabilities.find(c => c.productId === order.productId)!;
      const duration = order.targetQty / cap.uph;
      
      m.tasksMap.set(order.productId, { qty: order.targetQty, startTime: m.currentTime });
      m.currentTime += duration;
    });

    sharedOrders.forEach(order => {
      const capableMachines = machineStats
        .map((s, idx) => ({ stats: s, cap: currentMachines[idx].capabilities.find(c => c.productId === order.productId) }))
        .filter(x => !!x.cap && x.cap.uph > 0);

      if (capableMachines.length === 0) return;

      for (let i = 0; i < order.targetQty; i++) {
        let best = capableMachines[0];
        let minFinish = best.stats.currentTime + (1 / best.cap!.uph);

        for (let j = 1; j < capableMachines.length; j++) {
          const finish = capableMachines[j].stats.currentTime + (1 / capableMachines[j].cap!.uph);
          if (finish < minFinish) {
            minFinish = finish;
            best = capableMachines[j];
          }
        }

        const taskKey = order.productId;
        if (!best.stats.tasksMap.has(taskKey)) {
          best.stats.tasksMap.set(taskKey, { qty: 0, startTime: best.stats.currentTime });
        }
        const t = best.stats.tasksMap.get(taskKey)!;
        t.qty += 1;
        best.stats.currentTime = minFinish;
      }
    });

    const finalSchedules: MachineSchedule[] = machineStats.map(s => {
      const tasks: ScheduledTask[] = [];
      s.tasksMap.forEach((val, productId) => {
        const mOrig = currentMachines.find(m => m.machineId === s.id)!;
        const uph = mOrig.capabilities.find(c => c.productId === productId)!.uph;
        const duration = val.qty / uph;
        tasks.push({
          productId,
          startTime: val.startTime,
          duration: duration,
          endTime: val.startTime + duration,
          quantity: val.qty
        });
      });

      tasks.sort((a, b) => a.startTime - b.startTime);

      return {
        machineId: s.id,
        machineName: s.name,
        tasks,
        totalWorkingHours: s.currentTime
      };
    });

    this.schedules = finalSchedules;
  }
}
