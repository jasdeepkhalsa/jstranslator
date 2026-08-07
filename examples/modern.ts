import { readFile } from 'node:fs/promises';
import type { Logger } from './logging.js';

interface Order {
  id: string;
  total: number;
  note?: string;
}

type Currency = 'GBP' | 'EUR';

enum Status {
  Pending = 'pending',
  Shipped = 'shipped',
}

export const VAT_RATE = 0.2;

export async function loadOrders(path: string, logger?: Logger): Promise<Order[]> {
  try {
    const raw = await readFile(path, 'utf8');
    const orders = JSON.parse(raw) as Order[];
    return orders.filter((order) => order.total > 0);
  } catch (error) {
    logger?.warn(`could not read ${path}`);
    return [];
  }
}

export class Basket {
  #items: Order[] = [];
  static empty = new Basket();

  constructor(private currency: Currency = 'GBP') {}

  get total(): number {
    return this.#items.reduce((sum, item) => sum + item.total, 0);
  }

  add(order: Order): this {
    this.#items.push(order);
    return this;
  }
}

const names = ['ada', 'grace', 'katherine'];
const shouted = names.map((name) => name.toUpperCase()).join(', ');
const { length } = names;
const [first, ...rest] = names;

for (const name of names) {
  console.log(name === 'ada' ? 'the first' : name);
}

export default Basket;
