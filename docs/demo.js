import hoverIntent from './dist/index.js';

const cards = document.querySelectorAll('[data-intent-card]');
hoverIntent(cards, {
    interval: 100,
    sensitivity: 6,
    over() {
        this.classList.add('is-intent');
    },
    out() {
        this.classList.remove('is-intent');
    }
});

const menu = document.querySelector('[data-delegated-menu]');
const menuStatus = document.querySelector('[data-menu-status]');
const addItemButton = document.querySelector('[data-add-item]');

if (!(menu instanceof HTMLElement) ||
    !(menuStatus instanceof HTMLElement) ||
    !(addItemButton instanceof HTMLButtonElement)) {
    throw new Error('The delegated demo markup is incomplete.');
}

hoverIntent(menu, {
    selector: '[data-menu-item]',
    timeout: 120,
    over() {
        this.classList.add('is-intent');
        menuStatus.textContent = `Active: ${this.textContent.trim()}`;
    },
    out() {
        this.classList.remove('is-intent');
        menuStatus.textContent = 'Pause over a menu item to activate it.';
    }
});

let itemNumber = menu.querySelectorAll('[data-menu-item]').length;
addItemButton.addEventListener('click', () => {
    const item = document.createElement('button');
    item.className = 'menu-item';
    item.dataset.menuItem = '';
    item.type = 'button';
    item.textContent = `New item ${++itemNumber}`;
    menu.append(item);
    item.focus();
});
