import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/server/db';
import { gameTurn } from '@/server/game/turnLoop';

// POST /api/campaigns/[id]/turn — игровой цикл
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: campaignId } = await params;

  try {
    const body = await request.json();
    const { action, deltas } = body;

    if (!action) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'Action is required' } }, { status: 400 });
    }

    // 1. Валидация действия
    // (расширить Zod-схемой позже)

    // 2. Броски (если нужно) — решается движком правил внутри gameTurn
    // (старый блок удалён, теперь всё в turnLoop.ts)

    // 3. Игровой цикл с function calling (PDVA pipeline)
    // Получаем состояние мира и персонажа из БД
    const worldStateResult = await query(
      'SELECT * FROM world_state WHERE campaign_id = $1',
      [campaignId]
    );
    const worldState = worldStateResult.rows[0] || {};

    const characterResult = await query(
      `SELECT c.*, cl.name as class_name
       FROM characters c
       LEFT JOIN classes cl ON c.class_id = cl.id
       WHERE c.campaign_id = $1
       LIMIT 1`,
      [campaignId]
    );
    const characterState = characterResult.rows[0] || {};

    // Выполняем игровой ход через gameTurn (PDVA + function calling)
    const turnResult = await gameTurn(action, campaignId, worldState, characterState);

    const { narrative, options, rolls, stateChanges } = turnResult;

    // 4. Применение изменений уже произошло внутри gameTurn через tools
    // stateChanges содержит список того, что изменилось

    // 5. Фиксация в БД
    // Следующий seq в чате кампании
    const seqRes = await query(
      'SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM chat_messages WHERE campaign_id = $1',
      [campaignId]
    );
    let nextSeq = Number(seqRes.rows[0]?.next_seq || 1);

    // Сохраняем сообщение игрока
    await query(
      'INSERT INTO chat_messages (campaign_id, seq, role, content) VALUES ($1, $2, $3, $4)',
      [campaignId, nextSeq, 'player', action]
    );
    nextSeq += 1;

    // Сохраняем ответ мастера
    await query(
      'INSERT INTO chat_messages (campaign_id, seq, role, content) VALUES ($1, $2, $3, $4)',
      [campaignId, nextSeq, 'master', narrative]
    );

    // Сохраняем броски (если были)
    for (const rollData of rolls) {
      await query(
        'INSERT INTO rolls (campaign_id, actor_kind, actor_id, dice, result, purpose, detail) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [campaignId, 'pc', characterState.id || null, rollData.formula, rollData.total, 'attack', JSON.stringify({ rolls: rollData.rolls })]
      );
    }

    // 6. Ответ
    return NextResponse.json({
      narrative,
      rolls,
      state_changes_applied: stateChanges,
      options,
      world_state: worldState
    });

  } catch (error) {
    console.error('Error in turn loop:', error);
    return NextResponse.json({ error: { code: 'TURN_ERROR', message: 'Failed to process turn' } }, { status: 500 });
  }
}