---
name: rive
description: >-
  Собирает анимацию Rive вручную: генератор на Node пишет .riv через
  rive-writer.mjs, кладёт файл в apps/app/src/animations, проверяет кадры
  в превью и встраивает ролик в React через @rive-app/react-canvas.
  Используй, когда просят Rive-анимацию, .riv, зацикленное или одноразовое
  движение, или правку ролика в apps/app/src/animations.
---

# Rive

Ролики собираются кодом, без редактора Rive. Кодировщик — [`rive-writer.mjs`](rive-writer.mjs) в этой папке (формат файла 7). Готовый файл и его генератор лежат в `apps/app/src/animations/`:

```
apps/app/src/animations/generate-<name>.mjs
apps/app/src/animations/<name>.riv
```

В `.riv` нет текста и кнопок. Подписи остаются в интерфейсе и идут через словари `apps/app/src/locale/`.

Плеер — `@rive-app/react-canvas`. Если пакета ещё нет в `apps/app`, поставь его перед встраиванием ролика. Превью берёт `rive.js` и `rive.wasm` из `@rive-app/canvas`. Wasm в приложении плеер берёт с unpkg. Свой хостинг wasm не делай, пока это не попросили.

Цвета, отступы и размеры в CSS компонента бери из `apps/app/src/ui/tokens.css`. Экран собирай из `apps/app/src/ui`.

## Ход работы

```
- [ ] 1. Сценарий в две-три строки, подтверждённый пользователем
- [ ] 2. Генератор → apps/app/src/animations/<name>.riv
- [ ] 3. Превью кадров, правка, повтор
- [ ] 4. Компонент, который играет ролик
```

### 1. Сценарий

Коротко: что движется и что это значит. Дождись правки, потом пиши код. Правило движения кодируй буквально. «Синим становится только когда полоса пройдена целиком» — так и в функции состояния, не «примерно так».

### 2. Генератор

`apps/app/src/animations/generate-<name>.mjs`:

```js
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TYPE,
  argb,
  createScene,
  encodeRive,
} from '../../../../.cursor/skills/rive/rive-writer.mjs';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '<name>.riv');
```

- `createScene()` даёт `add(type, props)` (возвращает id объекта), `doubleTrack`, `colorTrack`, `objects`, `tracks`.
- `encodeRive({ objects, tracks, fps, duration, easeId })` пишет один артборд, зацикленную анимацию `idle` и стейт-машину `State Machine 1`.
- `encodeRive({ …, loop: 0 })` — одноразовая анимация, последний кадр держится.
- `clips: [{ name, tracks, duration, loop }]` пишет несколько анимаций вместо `idle`. `writeMachine(writer)` собирает свою стейт-машину: `writer.object(type, props)`.
- `intro: { tracks, duration }` добавляет одноразовую `intro`; когда она кончается, играет `idle`. Последний кадр intro совпадает с первым кадром idle.
- `argb('#RRGGBB', alpha)` — цвет, `alpha` от 0 до 1. Нет типа или свойства — добавь его в `TYPE` / `PROP` с ключом из `include/rive/generated/*_base.hpp` рантайма Rive (формат 7).
- Артборд — первый объект: `add(TYPE.artboard, { name, width, height, clip: true, defaultStateMachineId: 0 })`.
- Объекты, добавленные раньше, рисуются сверху. Сначала герой, фон — в конце.
- Запуск: `node apps/app/src/animations/generate-<name>.mjs`.

Каждый движущийся объект — чистая функция `state(frame)`. `sampledKeys` снимает её каждые 2 кадра и выкидывает ключи, где значение не меняется. У таких треков `linear: true`: сглаживание уже внутри функции состояния.

```js
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const lerp = (from, to, t) => from + (to - from) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const ramp = (frame, start, frames) => easeInOut(clamp01((frame - start) / frames));

const squash = (frame, landedAt) => {
  const t = frame - landedAt;
  if (t < 0 || t > 16) return 0;
  return 0.2 * Math.exp(-t / 5) * Math.cos((2 * Math.PI * t) / 12);
};

const round = (value) => Math.round(value * 1000) / 1000;
const sampledKeys = (stateAt, property) => {
  const keys = [];
  for (let frame = 0; frame <= DURATION; frame += 2) {
    keys.push([frame, round(stateAt(frame)[property])]);
  }
  return keys.filter(
    ([, value], index) =>
      index === 0 ||
      index === keys.length - 1 ||
      value !== keys[index - 1][1] ||
      value !== keys[index + 1][1],
  );
};
```

Чтобы погасить слой, положи акцентную фигуру поверх нейтральной и анимируй `opacity`. Отдельный цветовой трек для этого не нужен. `random` — с зерном, чтобы повторная сборка давала тот же файл.

Цвет бери с поверхности, на которой ролик сидит. Значения — из `apps/app/src/ui/tokens.css`. Светлая бумага входа: чернила `--color-ink` с альфой, акцент `--color-paper-accent`. Тёмный интерфейс приложения: `--color-text` с альфой, акцент `--color-accent`. Непрозрачный серый не используй. Просвечивающие фигуры показывают то, что под ними: сетку и направляющие под них не клади. Один акцент. Второй цвет — только если он несёт отдельное значение, которое попросил пользователь. Два просвечивающих цвета друг на друге мутнеют: уходящий слой уводи в ноль, пока новый появляется. Момент завершения отмечай небольшим скачком масштаба.

Маленький артборд, 60 fps. Петля около 10 секунд, если сцена не требует иного.

Движение:

- Место назначения не выглядит готовым, пока герой не прилетел. Ячейка нейтральная до посадки.
- Сажай на пустое место и заполняй его. Не сажай поверх уже готового содержимого и не подменяй его.
- Вторичное свечение держи заметно слабее героя, иначе оно читается как место посадки.
- Масштаб обводки растёт вместе с фигурой. Бери тонкую базовую толщину. Ключевать `strokeThickness` нельзя: в веб-превью фигура пропадала.
- Масштаб скруглённого прямоугольника плющит радиус углов. Растущую полосу ключуй через `pathWidth` прямоугольника и `x` фигуры.
- Бесшовная петля: последний кадр равен первому. Всё, что появилось за цикл, исчезает до конца.

### 3. Превью

```bash
mkdir -p /tmp/rive-check
CANVAS=$(node --input-type=module -e "
import { createRequire } from 'node:module'
import { realpathSync } from 'node:fs'
import { dirname } from 'node:path'
const pkg = realpathSync(new URL('./node_modules/@rive-app/react-canvas/package.json', import.meta.url))
console.log(dirname(createRequire(pkg).resolve('@rive-app/canvas/rive.js')))
")
cp "$CANVAS"/rive.js "$CANVAS"/rive.wasm .cursor/skills/rive/preview.html /tmp/rive-check/
cp apps/app/src/animations/<name>.riv /tmp/rive-check/
cd /tmp/rive-check && python3 -m http.server 8765 --bind 127.0.0.1
```

Открой `http://127.0.0.1:8765/preview.html?riv=<name>.riv&w=<width>&h=<height>&times=1.6,2.4,9.6&v=1`. `w` и `h` — размер артборда, важна пропорция. `times` — секунды, на которые перемотать `idle`. Для одноразовой анимации добавь `replay=2500`: живой плеер перезапускает стейт-машину. `anim=intro` смотрит вступление.

Смотри ключевые моменты: полёт, посадка, финал, последний кадр против живого старта. После каждой пересборки копируй `.riv` заново и увеличивай `v`: превью кэширует файл.

Покажи кадры пользователю: скриншот живого плеера и ключевых моментов. Описывать ролик без картинки нельзя.

### 4. Компонент

Ролик одного экрана держи рядом с этим экраном. Общий контрол клади в `apps/app/src/ui` и экспортируй из `index.ts`.

```tsx
import { useRive } from '@rive-app/react-canvas';
import src from '../animations/<name>.riv?url';

import styles from './<Name>Animation.module.css';

export function <Name>Animation() {
  const { RiveComponent } = useRive({
    src,
    stateMachines: 'State Machine 1',
    autoplay: true,
  });

  return <RiveComponent className={styles.root} aria-hidden />;
}
```

Путь к `.riv` поправь относительно файла компонента. В CSS-модуле держи пропорцию артборда: ширина из раскладки, высота из отношения сторон. Размеры и радиусы — через переменные из `tokens.css`. Клиент импортирует только `.riv?url`. Генератор и `rive-writer.mjs` в бандл не попадают.

Одноразовая анимация тоже идёт через `State Machine 1` и остаётся на последнем кадре. Повтор — дело вызывающего кода, не зацикливание файла.
