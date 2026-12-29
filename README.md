# ИИ-Мастер — текстовая RPG с ИИ-гейм-мастером

Модель-агностичная оболочка для текстовых RPG с ИИ-мастером, ведущим повествование.

## Стек

- **Next.js 16** (App Router) — BFF как полноценный бэкенд
- **PostgreSQL 16** — единственный источник правды (состояние, канон, журналы)
- **OpenAI SDK** — подключение любой OpenAI-совместимой модели через env
- **TypeScript** — везде

## Архитектура

- **БД как source of truth** — всё состояние в PostgreSQL (кампании, персонажи, мир, NPC, события)
- **BFF валидирует** — дельты от ИИ проходят через Zod-схемы перед применением
- **Кубики в коде** — броски, проверки, урон считает детерминированный движок, не модель
- **Function calling** — ИИ-мастер вызывает tools (roll_dice, update_character, add_item, create_npc)
- **PDVA pipeline** — Plan → Diff → Validate → Apply

## Запуск

```bash
# 1. Поднять PostgreSQL
docker compose up -d

# 2. Установить зависимости
npm install

# 3. Настроить .env
# DATABASE_URL=postgres://aimaster:***@127.0.0.1:5433/aimaster
# AI_BASE_URL=http://10.127.0.111:8000/v1
# AI_MODEL=qwen4-35b
# AI_API_KEY=***

# 4. Запустить
npm run dev
```

Сервер: `http://localhost:3000`

## Структура

```
app/
  api/
    campaigns/          # CRUD кампаний
      [id]/turn/        # игровой цикл
  page.tsx              # UI
server/
  db/                   # PostgreSQL connections
  game/
    dice.ts             # кубики
    turnLoop.ts         # PDVA + function calling
  ai/
    master.ts           # ИИ-мастер (старый, без tools)
```

## Модуль ИИ

Модель подключается через env (model-agnostic):
- OpenAI-совместимый API
- Локальные модели (Ollama, LM Studio)
- Облачные провайдеры

ИИ-мастер использует function calling для бросков и изменений состояния.
