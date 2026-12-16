# ExamPrep — инструкции для Claude

Статическая образовательная платформа (React + TypeScript + Vite + Tailwind v4) для подготовки к экзаменам
по пяти географическим дисциплинам. Без сервера: контент — статические JSON в `public/data`, прогресс — localStorage.

## Структура
- `pipeline/` — конвейер подготовки контента (Python 3.9 + pandoc 3, запускать `python -I`).
  - `sources/*.docx` — исходные документы (НЕ коммитятся: содержат ФИО и подписи).
  - `ast/` — pandoc JSON AST исходников (не коммитится).
  - `seg/<id>.json` — карта разметки: какие блоки AST относятся к какому билету/вопросу, что исключено и почему.
  - `orphan_images.json` — изображения, лежащие в .docx, но не размещённые в тексте; привязаны к вопросам.
  - `build_content.py` — DOCX → `public/data/<id>/content.json` (оригинальные ответы в HTML), `img/*.webp`, `search.json`, `pipeline/text/<id>/*.txt`.
  - `reconcile.py` — независимая пословная сверка опубликованного текста с исходниками.
  - `study/<id>/<qid>.json` — сгенерированные учебные материалы (конспект, термины, карточки, тесты, фактчек); схема — `validate_study.py`.
  - `mnemonics/<id>/<qid>.json` — ассоциации к топонимам (сгенерированы; правила и типы true/sound/image — `MNEMONICS_GUIDE.md`, проверка — `validate_mnemonics.py`).
  - `build_study.py` — сборка `study.json` (вместе с ассоциациями и их карточками `qid#mN`) и `tests.json` + `public/data/index.json`.
- `src/` — приложение. Страницы в `src/pages`, общие компоненты в `src/components`, данные/состояние в `src/lib`.
- `tests/` — Playwright e2e-тесты и скрипт скриншотов.

## Правила
- Оригинальные ответы не редактировать вручную: только через `seg/*.json` и `build_content.py`.
- Сгенерированный контент всегда отделён от оригинала (в UI помечен «Сгенерировано»).
- Не публиковать ФИО, подписи, протоколы, исходные .docx.
- Добавление дисциплины: см. README.md, раздел «Добавление дисциплины».

## Команды
- `npm run dev` / `npm run build` / `npm run preview`
- `npm run content` — полная пересборка контента из .docx (нужны pandoc и исходники)
- `npm run test:e2e` — Playwright
