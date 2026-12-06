# squiddy-hover-intent

A small, framework-agnostic TypeScript utility for intent-aware pointer
interactions in modern browsers. It has no runtime dependencies.

## Install

```sh
npm install squiddy-hover-intent
```

## Use

```ts
import hoverIntent from 'squiddy-hover-intent';

const stop = hoverIntent(document.querySelectorAll('.menu-item'), {
    over() {
        this.classList.add('is-open');
    },
    out() {
        this.classList.remove('is-open');
    },
    timeout: 150
});

// Later, when this interaction is removed, cancel its listeners and timers.
stop();
```

Pass one `Element` or an iterable of elements. The callbacks run with the
matched element as `this` and receive the event that caused the callback.
If `out` is omitted, `over` is used for both transitions.

Delegated event handling supports matching descendants added later:

```ts
const stop = hoverIntent(document.querySelector('.menu')!, {
    selector: '.menu-item',
    over() {
        this.classList.add('is-open');
    },
    out() {
        this.classList.remove('is-open');
    }
});
```

## Options

| Option | Default | Description |
| --- | ---: | --- |
| `over` | Required | Called after the pointer slows within the sensitivity threshold. |
| `out` | `over` | Called after leaving, following `timeout`. |
| `selector` | `null` | CSS selector for delegated matching descendants. |
| `interval` | `100` | Milliseconds between position checks; must be positive. |
| `sensitivity` | `6` | Maximum movement in CSS pixels to count as intent; must be positive. |
| `timeout` | `0` | Milliseconds to wait before calling `out`. Re-entry cancels it. |
| `ignoreScroll` | `false` | Ignore pointer entry after scrolling until the pointer moves. |

Touch-end calls `over` immediately because touch input has no hover movement to
measure. Provide an equivalent click or keyboard interaction for controls that
must be usable without hover.

## Demo page

The interactive demo lives in [`docs/`](./docs/). The
[Pages workflow](./.github/workflows/pages.yml) builds and deploys it on pushes
to `master`. In repository settings, enable GitHub Pages with **GitHub Actions**
as the build and deployment source.

## Attribution and license

This clean TypeScript implementation preserves the behavior and licensing
attribution of the original version by Brian Cherne. The original source is
available in the [upstream repository](https://github.com/briancherne/jquery-hoverIntent/blob/master/jquery.hoverIntent.js)
and on [Brian Cherne's project page](https://cherne.net/brian/resources/jquery.hoverIntent.html).
The original and this implementation are distributed under the MIT license;
see [LICENSE](./LICENSE).
