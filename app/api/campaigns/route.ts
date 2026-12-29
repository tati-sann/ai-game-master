import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/server/db';

// GET /api/campaigns — список кампаний
export async function GET() {
  try {
    const result = await query('SELECT * FROM campaigns ORDER BY created_at DESC');
    return NextResponse.json({ campaigns: result.rows });
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    return NextResponse.json({ error: { code: 'DB_ERROR', message: 'Failed to fetch campaigns' } }, { status: 500 });
  }
}

// POST /api/campaigns — создание кампании
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, setting_id } = body;

    if (!name) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'Name is required' } }, { status: 400 });
    }

    const result = await query(
      'INSERT INTO campaigns (name, setting_id, status) VALUES ($1, $2, $3) RETURNING *',
      [name, setting_id || null, 'active']
    );

    return NextResponse.json({ campaign: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('Error creating campaign:', error);
    return NextResponse.json({ error: { code: 'DB_ERROR', message: 'Failed to create campaign' } }, { status: 500 });
  }
}