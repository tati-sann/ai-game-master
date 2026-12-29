import OpenAI from 'openai';
import { query } from '../db';
import { roll } from './dice';
import type { ChatCompletionTool } from 'openai/resources/chat/completions';

// Инициализация клиента
const ai = new OpenAI({
  baseURL: process.env.AI_BASE_URL || 'http://10.127.0.111:8000/v1',
  apiKey: process.env.AI_API_KEY || 'not-needed-for-local',
});

// Tools для function calling
const TOOLS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'roll_dice',
      description: 'Бросить кубики для проверки действия или атаки',
      parameters: {
        type: 'object',
        properties: {
          formula: {
            type: 'string',
            description: 'Формула броска, например "d20+5" или "2d6+3"',
          },
          purpose: {
            type: 'string',
            description: 'Цель броска: attack, check, damage',
          },
        },
        required: ['formula', 'purpose'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_character',
      description: 'Обновить характеристики персонажа (HP, локация, инвентарь)',
      parameters: {
        type: 'object',
        properties: {
          field: {
            type: 'string',
            description: 'Поле для обновления: hp_current, location, money',
          },
          value: {
            description: 'Новое значение',
          },
        },
        required: ['field', 'value'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_item',
      description: 'Добавить предмет в инвентарь персонажа',
      parameters: {
        type: 'object',
        properties: {
          item: {
            type: 'string',
            description: 'Название предмета',
          },
          quantity: {
            type: 'number',
            description: 'Количество (по умолчанию 1)',
          },
        },
        required: ['item'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_npc',
      description: 'Создать нового NPC в мире',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Имя NPC',
          },
          role: {
            type: 'string',
            description: 'Роль: merchant, guard, quest_giver',
          },
          location: {
            type: 'string',
            description: 'Где находится NPC',
          },
        },
        required: ['name', 'role'],
      },
    },
  },
];

// System prompt с multi-step протоколом
const SYSTEM_PROMPT = `Ты — ИИ-Мастер текстовой RPG. Твоя задача — вести повествование и управлять миром через tools.

ПРОТОКОЛ ДЕЙСТВИЙ (PDVA):
1. Plan: проанализируй действие игрока и спланируй, что должно произойти
2. Diff: используй tools для бросков кубиков и обновлений состояния
3. Validate: дождись результатов tools, не выдумывай их
4. Apply: наррируй результат на основе полученных данных

ПРАВИЛА:
- НИКОГДА не наррируй результаты бросков до вызова roll_dice
- НИКОГДА не изменяй состояние мира напрямую — только через tools
- Используй roll_dice для всех проверок (атаки, ловкость, убеждение)
- Используй update_character для изменения HP, локации, денег
- Используй add_item для добавления предметов в инвентарь
- Используй create_npc для появления новых персонажей
- После всех tools напиши атмосферный нарратив (2-4 предложения на русском)
- Предложи 3-4 варианта действий для игрока

ФОРМАТ ОТВЕТА:
Сначала вызови необходимые tools, затем верни:
{
  "narrative": "текст описания события",
  "options": ["вариант 1", "вариант 2", "вариант 3"]
}`;

export interface GameTurnResult {
  narrative: string;
  options: string[];
  rolls: Array<{ formula: string; total: number; rolls: number[] }>;
  stateChanges: Array<{ op: string; target: string; value?: any }>;
}

// Выполнение tool call
async function executeTool(
  toolName: string,
  args: any,
  campaignId: string,
  characterId: string | null
): Promise<any> {
  switch (toolName) {
    case 'roll_dice': {
      const result = roll(args.formula);
      return {
        formula: args.formula,
        total: result.total,
        rolls: result.rolls,
        modifier: result.modifier,
      };
    }

    case 'update_character': {
      if (!characterId) {
        return { error: 'Персонаж не найден' };
      }
      const field = args.field;
      const value = args.value;

      // Валидация полей
      const allowedFields = ['hp_current', 'location', 'money'];
      if (!allowedFields.includes(field)) {
        return { error: `Поле ${field} не разрешено` };
      }

      await query(
        `UPDATE characters SET ${field} = $1 WHERE id = $2`,
        [value, characterId]
      );

      return { field, value, success: true };
    }

    case 'add_item': {
      if (!characterId) {
        return { error: 'Персонаж не найден' };
      }

      const item = args.item;
      const quantity = args.quantity || 1;

      // Проверка: есть ли уже такой предмет
      const existing = await query(
        'SELECT id, quantity FROM inventory WHERE character_id = $1 AND name = $2',
        [characterId, item]
      );

      if (existing.rows.length > 0) {
        // Увеличить количество
        await query(
          'UPDATE inventory SET quantity = quantity + $1 WHERE id = $2',
          [quantity, existing.rows[0].id]
        );
      } else {
        // Добавить новый
        await query(
          'INSERT INTO inventory (character_id, name, quantity) VALUES ($1, $2, $3)',
          [characterId, item, quantity]
        );
      }

      return { item, quantity, success: true };
    }

    case 'create_npc': {
      const name = args.name;
      const role = args.role;
      const location = args.location || null;

      // Сохраняем локацию в canon (JSONB)
      const result = await query(
        `INSERT INTO npcs (campaign_id, name, role, canon)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, role`,
        [campaignId, name, role, JSON.stringify({ location })]
      );

      return { npc: result.rows[0], success: true };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

// Главная функция игрового хода с function calling
export async function gameTurn(
  action: string,
  campaignId: string,
  worldState: any,
  characterState: any
): Promise<GameTurnResult> {
  const rolls: GameTurnResult['rolls'] = [];
  const stateChanges: GameTurnResult['stateChanges'] = [];

  try {
    // Получаем ID персонажа
    const characterId = characterState?.id || null;

    // Первый вызов модели с tools
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `Действие игрока: ${action}

Состояние мира: ${JSON.stringify(worldState, null, 2)}
Персонаж: ${JSON.stringify(characterState, null, 2)}

Используй tools для бросков и обновлений, затем наррируй результат.`,
      },
    ];

    let completion = await ai.chat.completions.create({
      model: process.env.AI_MODEL || 'qwen4-35b',
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: 0.7,
      max_tokens: 1500,
    });

    let message = completion.choices[0]?.message;

    // Обрабатываем tool calls если они есть
    if (message?.tool_calls && message.tool_calls.length > 0) {
      messages.push(message);

      for (const toolCall of message.tool_calls) {
        if (toolCall.type !== 'function') continue;

        const functionName = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments || '{}');

        // Выполняем tool
        const result = await executeTool(functionName, args, campaignId, characterId);

        // Сохраняем результаты для логирования
        if (functionName === 'roll_dice') {
          rolls.push({
            formula: result.formula,
            total: result.total,
            rolls: result.rolls,
          });
        }

        if (functionName === 'update_character') {
          stateChanges.push({
            op: 'set_field',
            target: `character.${args.field}`,
            value: args.value,
          });
        }

        if (functionName === 'add_item') {
          stateChanges.push({
            op: 'add_item',
            target: 'character.inventory',
            value: { item: args.item, quantity: args.quantity || 1 },
          });
        }

        if (functionName === 'create_npc') {
          stateChanges.push({
            op: 'create_npc',
            target: 'world.npcs',
            value: result.npc,
          });
        }

        // Добавляем результат tool call в сообщения
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      }

      // Второй вызов модели для получения финального нарратива
      completion = await ai.chat.completions.create({
        model: process.env.AI_MODEL || 'qwen4-35b',
        messages,
        temperature: 0.7,
        max_tokens: 1000,
        response_format: { type: 'json_object' },
      });
    }

    // Парсим финальный ответ
    const content = completion.choices[0]?.message?.content || '{}';
    let parsed: any;

    try {
      parsed = JSON.parse(content);
    } catch {
      // Если не JSON — используем как есть
      parsed = { narrative: content, options: [] };
    }

    return {
      narrative: parsed.narrative || 'Действие выполнено.',
      options: Array.isArray(parsed.options) ? parsed.options : ['Продолжить', 'Осмотреться', 'Уйти'],
      rolls,
      stateChanges,
    };
  } catch (error) {
    console.error('Game turn failed:', error);

    // Fallback при ошибке
    return {
      narrative: 'Мир вокруг zareagировал на ваше действие. (Временная заглушка — AI недоступен)',
      options: ['Осмотреться', 'Поговорить', 'Отправиться дальше'],
      rolls: [],
      stateChanges: [],
    };
  }
}
