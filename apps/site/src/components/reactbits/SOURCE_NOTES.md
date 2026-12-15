# React Bits component adaptations

Source repository: [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits), fetched on 2026-12-03.

- [ElasticSlider.tsx](https://github.com/DavidHDev/react-bits/blob/main/src/ts-default/Components/ElasticSlider/ElasticSlider.tsx)
- [ElasticSlider.css](https://github.com/DavidHDev/react-bits/blob/main/src/ts-default/Components/ElasticSlider/ElasticSlider.css)
- [AnimatedList.tsx](https://github.com/DavidHDev/react-bits/blob/main/src/ts-default/Components/AnimatedList/AnimatedList.tsx)
- [AnimatedList.css](https://github.com/DavidHDev/react-bits/blob/main/src/ts-default/Components/AnimatedList/AnimatedList.css)
- [License](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), retained in `REACT_BITS_LICENSE.md`.

The source uses React and native animation engines. This project replaces optional Hugeicons defaults with existing Lucide icons and removes demo list entries. Slider spring physics, elastic drag, boundary rebound, keyboard input and controlled values remain. Thickness and fill use transform scaling; constant track dimensions are set outside animation frames. List entrance, spring indicator and internal scroll remain; the indicator uses transform scaling, and color filters/backdrop blur are removed. List activation is keyboard accessible, controlled selection follows the real audio track, and motion settings or reduced motion disable optional animation.

The current upstream license is MIT plus Commons Clause, Copyright (c) 2026 David Haz. It permits use inside this website and restricts selling or redistributing the components themselves. It is not an unmodified MIT license.
