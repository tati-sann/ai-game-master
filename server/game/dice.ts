// Игровой движок: кубики, проверки, применение дельт

export interface DiceResult {
  formula: string;
  rolls: number[];
  total: number;
  modifier: number;
}

// Бросок кубиков: "2d6+3", "d20", "1d8+2"
export function roll(formula: string): DiceResult {
  const match = formula.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) throw new Error(`Invalid dice formula: ${formula}`);

  const numDice = match[1] ? parseInt(match[1]) : 1;
  const dieType = parseInt(match[2]);
  const modifier = match[3] ? parseInt(match[3]) : 0;

  const rolls: number[] = [];
  for (let i = 0; i < numDice; i++) {
    rolls.push(Math.floor(Math.random() * dieType) + 1);
  }

  const total = rolls.reduce((a, b) => a + b, 0) + modifier;

  return { formula, rolls, total, modifier };
}

// Проверка: d20 + модификатор против сложности
export interface CheckResult {
  success: boolean;
  roll: DiceResult;
  difficulty: number;
  margin: number;
}

export function check(modifier: number, difficulty: number): CheckResult {
  const rollResult = roll('d20');
  const total = rollResult.total + modifier;
  const success = total >= difficulty;
  const margin = total - difficulty;

  return { success, roll: rollResult, difficulty, margin };
}

// Применение дельт состояния (от ИИ или вручную)
export interface StateDelta {
  op: 'set_field' | 'add_item' | 'remove_item' | 'npc_status' | 'task_status' | 'relationship' | 'world_tick_result';
  target: string;
  field?: string;
  value?: any;
  item?: string;
  quantity?: number;
  status?: string;
  delta?: number;
}

export function validateDelta(delta: StateDelta): boolean {
  // Базовая валидация (расширить Zod-схемой позже)
  if (!delta.op || !delta.target) return false;
  
  const validOps = ['set_field', 'add_item', 'remove_item', 'npc_status', 'task_status', 'relationship', 'world_tick_result'];
  if (!validOps.includes(delta.op)) return false;

  return true;
}