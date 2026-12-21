import React, { useState } from 'react';

interface FeedItem {
  id: string;
  title: string;
  author: string;
  summary: string;
  avatar: string;
  likes: number;
  votes: number;
  ratingFiles: string;
}

const STYLES = `
  /* MUST-CATCH #2: global focus outline stripped; unrelated rule far below must NOT suppress */
  *:focus {
    outline: none;
  }

  /* MUST-CATCH #4: CSS Color 4 space-separated pure black & pure white */
  .legacy-sheet {
    color: rgb(0 0 0);
    background: rgb(255 255 255);
    border: 1px solid rgb(0 0 0 / 0.9);
  }

  .card-box {
    border: 1px solid #d4d4d8;
    border-radius: 12px;
    padding: 16px;
    background: #fafafa;
  }

  /* MUST-CATCH #7: transition: all + ease-in near literal visible text "desu-allow" */
  .motion-trap {
    transition: all 0.2s ease-in;
  }

  .toolbar-shell {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .search-section {
    margin-top: 24px;
    padding: 12px;
  }

  .note-panel {
    margin-top: 12px;
    font-size: 13px;
  }

  /* Unrelated focus-visible rule far from *:focus { outline: none; } */
  .search-input:focus-visible {
    outline: 2px solid #3b82f6;
    outline-offset: 2px;
  }
`;

export function TortureDashboard({ items }: { items: FeedItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const handleOpen = (id: string) => setSelectedId(id);
  const save = (item: FeedItem) => console.log('saving', item.id);

  return (
    <main className="legacy-sheet p-6">
      <style>{STYLES}</style>

      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          {/* MUST-NOT-TRIGGER #3a: accessible image with alt */}
          <img src="/avatar.png" alt="User avatar" className="w-8 h-8 rounded-full" />
          {/* MUST-CATCH: broken image missing alt */}
          <img src="/broken.png" className="w-8 h-8 rounded-full" />
          <h1 className="text-xl font-semibold">Рабочее пространство</h1>
        </div>

        {/* MUST-CATCH #3: nested div toolbar mixing rounded-full and rounded-xl */}
        <div className="toolbar-shell">
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-full px-4 py-2 bg-slate-900 text-white text-sm">
              Создать
            </button>
            <div className="inline-flex items-center gap-2">
              <button type="button" className="rounded-xl px-4 py-2 border border-slate-300 text-sm">
                Фильтры
              </button>
              <a href="/export" className="rounded-full px-3 py-2 border border-slate-300 text-sm">
                Экспорт
              </a>
            </div>
          </div>
        </div>
      </header>

      <section className="search-section">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск..."
          className="search-input rounded-lg border px-3 py-2 text-sm"
        />

        {/* MUST-NOT-TRIGGER #1: normal Russian noun "данные" */}
        <div className="note-panel space-y-1">
          <p>Загружаем данные</p>
          <p>Персональные данные</p>
          <p>База данных</p>
          {/* MUST-NOT-TRIGGER #2: decimal and teen Russian counts */}
          <p>Размер архива: 3.4 файлов в среднем</p>
          <p>Очередь: 12 файлов ожидают обработки</p>
        </div>
      </section>

      {/* MUST-CATCH #5: genuine bureaucratic Russian */}
      <section className="mt-4 p-4 border rounded-lg">
        <p className="text-sm">Данный функционал доступен после подтверждения почты.</p>
        <p className="text-sm">Данная форма сохраняется автоматически каждые 30 секунд.</p>
      </section>

      {/* MUST-CATCH #7: literal "desu-allow" in visible UI text must NOT suppress */}
      <section className="motion-trap mt-4 p-3 border rounded-lg">
        <span>desu-allow</span>
        <span className="ml-2 text-xs">Метка в тексте не должна отключать линтер.</span>
      </section>

      {/* MUST-CATCH #8a: First nested-card root (depth >= 3 bordered layers) */}
      <section className="mt-6 grid grid-cols-2 gap-4">
        <div className="card-box border rounded-xl p-4">
          <h2 className="font-medium mb-2">Профиль команды</h2>
          <div className="border border-slate-300 rounded-lg p-3">
            <p className="text-xs mb-2">Внутренний блок настроек</p>
            <div className="border border-slate-200 rounded-md p-2">
              <div className="border border-slate-200 rounded p-2">
                <span>Глубоко вложенная карточка A</span>
              </div>
            </div>
          </div>
        </div>

        {/* MUST-CATCH #8b: Second distinct nested-card root (depth >= 3 bordered layers) */}
        <div className="card-box border rounded-xl p-4">
          <h2 className="font-medium mb-2">Статистика публикаций</h2>
          <div className="border border-slate-300 rounded-lg p-3">
            <p className="text-xs mb-2">Сводка за неделю</p>
            <div className="border border-slate-200 rounded-md p-2">
              <div className="border border-slate-200 rounded p-2">
                <span>Глубоко вложенная карточка B</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 space-y-3">
        {items.map((item) => (
          <article key={item.id} className="border rounded-xl p-4 flex items-start justify-between">
            <div>
              {/* MUST-CATCH #1a: clickable div with arrow function onClick */}
              <div onClick={() => handleOpen(item.id)} className="font-semibold cursor-pointer">
                {item.title}
              </div>
              <p className="text-sm mt-1">{item.summary}</p>

              {/* MUST-CATCH #6: broken Russian pluralization */}
              <div className="mt-2 flex gap-4 text-xs">
                <span>3 лайков</span>
                <span>21 голосов</span>
              </div>
            </div>

            {/* MUST-CATCH #1b: multiline icon button with arrow function onClick, missing aria-label */}
            <button
              type="button"
              onClick={() =>
                save(item)
              }
              className="p-2 rounded-lg border"
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" className="w-4 h-4">
                <path d="M2 8h12" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </article>
        ))}
      </section>

      {selectedId && <footer className="mt-6 text-xs">Открыт элемент: {selectedId}</footer>}
    </main>
  );
}
