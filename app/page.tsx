'use client';

import { useState } from 'react';

export default function Home() {
  const [action, setAction] = useState('');
  const [output, setOutput] = useState('');
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const API_BASE = 'http://localhost:3001';

  async function loadCampaigns() {
    setOutput('Загрузка кампаний...\n');
    try {
      const res = await fetch(`${API_BASE}/api/campaigns`);
      const data = await res.json();
      
      if (data.campaigns && data.campaigns.length > 0) {
        setCampaignId(data.campaigns[0].id);
        setOutput(`✅ Найдено кампаний: ${data.campaigns.length}\nИспользуем: ${data.campaigns[0].name}\nID: ${data.campaigns[0].id}\n`);
      } else {
        setOutput('❌ Кампаний не найдено.\n');
      }
    } catch (err: any) {
      setOutput(`❌ Ошибка: ${err.message}\n`);
    }
  }

  async function sendAction(customAction?: string) {
    const userAction = customAction || action.trim();
    if (!userAction) {
      alert('Введи действие!');
      return;
    }

    if (!campaignId) {
      await loadCampaigns();
      if (!campaignId) return;
    }

    setLoading(true);
    setOutput(`Действие: ${userAction}\nОтправка к ИИ-мастеру...\n\n`);

    try {
      const res = await fetch(`${API_BASE}/api/campaigns/${campaignId}/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: userAction })
      });

      const data = await res.json();

      if (data.narrative) {
        let html = `<div style="color: #e4e4e7; line-height: 1.6; margin-bottom: 1rem;">${data.narrative}</div>`;
        
        if (data.rolls && data.rolls.length > 0) {
          html += `<div style="color: #a78bfa; margin-bottom: 0.5rem;">🎲 Броски: ${JSON.stringify(data.rolls)}</div>`;
        }
        
        if (data.state_changes_applied && data.state_changes_applied.length > 0) {
          html += `<div style="color: #22c55e; margin-bottom: 0.5rem;">📝 Изменения состояния: ${data.state_changes_applied.length}</div>`;
        }
        
        if (data.options && data.options.length > 0) {
          html += `<div style="margin-top: 1rem;"><strong style="color: #a78bfa;">Варианты действий:</strong><br>`;
          data.options.forEach((opt: string) => {
            html += `<button onclick="window.sendActionFromOption('${opt.replace(/'/g, "\\'")}')" style="background: rgba(167, 139, 250, 0.2); border: 1px solid rgba(167, 139, 250, 0.4); color: #a78bfa; padding: 0.5rem 1rem; margin: 0.25rem; border-radius: 6px; cursor: pointer; font-size: 0.9rem;">${opt}</button>`;
          });
          html += `</div>`;
        }
        
        setOutput(prev => prev + html);
      } else {
        setOutput(prev => prev + `❌ Ответ: ${JSON.stringify(data, null, 2)}\n`);
      }

      if (!customAction) setAction('');
    } catch (err: any) {
      setOutput(prev => prev + `❌ Ошибка: ${err.message}\n`);
    } finally {
      setLoading(false);
    }
  }

  // Обработчик клика по варианту действия — через глобальную функцию
  if (typeof window !== 'undefined') {
    (window as any).sendActionFromOption = (opt: string) => sendAction(opt);
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
      color: '#e4e4e7',
      padding: '2rem',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <h1 style={{
          fontSize: '2.5rem',
          marginBottom: '0.5rem',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text'
        }}>
          ⚔️ ИИ-Мастер
        </h1>
        <p style={{ color: '#a1a1aa', marginBottom: '2rem', fontSize: '1.1rem' }}>
          Текстовая RPG с живым ИИ-мастером (модель qwen4-35b)
        </p>

        <div style={{
          background: 'rgba(34, 197, 94, 0.1)',
          border: '1px solid rgba(34, 197, 94, 0.3)',
          borderRadius: '12px',
          padding: '1rem',
          marginBottom: '2rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }}></span>
            <span>База данных: PostgreSQL (aimaster)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }}></span>
            <span>Модель: qwen4-35b (локальный сервер)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }}></span>
            <span>BFF: Next.js 16 (порт 3001)</span>
          </div>
        </div>

        <div style={{
          background: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '16px',
          padding: '1.5rem',
          marginBottom: '1rem'
        }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '1rem', color: '#a78bfa' }}>
            🎮 Игровой цикл
          </h2>
          
          <input
            type="text"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && sendAction()}
            placeholder="Введи действие (например: осмотреться, поговорить с NPC, атаковать)"
            style={{
              width: '100%',
              padding: '0.75rem',
              background: 'rgba(0, 0, 0, 0.3)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '8px',
              color: '#e4e4e7',
              fontSize: '1rem',
              marginBottom: '0.5rem'
            }}
          />
          
          <button
            onClick={() => sendAction()}
            disabled={loading}
            style={{
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              border: 'none',
              padding: '0.75rem 1.5rem',
              borderRadius: '8px',
              fontSize: '1rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              marginRight: '0.5rem',
              marginBottom: '0.5rem',
              opacity: loading ? 0.6 : 1
            }}
          >
            {loading ? 'Отправка...' : 'Отправить действие'}
          </button>
          
          <button
            onClick={loadCampaigns}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              color: '#e4e4e7',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              padding: '0.75rem 1.5rem',
              borderRadius: '8px',
              fontSize: '1rem',
              cursor: 'pointer'
            }}
          >
            Загрузить кампании
          </button>

          {output && (
            <div
              dangerouslySetInnerHTML={{ __html: output }}
              style={{
                background: 'rgba(0, 0, 0, 0.3)',
                borderRadius: '8px',
                padding: '1rem',
                marginTop: '1rem',
                fontFamily: '"Courier New", monospace',
                fontSize: '0.9rem',
                whiteSpace: 'pre-wrap',
                maxHeight: '400px',
                overflowY: 'auto'
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}