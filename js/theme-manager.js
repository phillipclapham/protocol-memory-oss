// Theme Manager - Handle dark mode toggle and persistence

class ThemeManager {
  constructor() {
    this.STORAGE_KEY = 'theme-preference';
    this.init();
  }

  init() {
    // Load saved theme preference or default to light mode
    const savedTheme = localStorage.getItem(this.STORAGE_KEY);

    if (savedTheme === 'dark') {
      this.enableDarkMode();
    } else {
      this.enableLightMode();
    }
  }

  enableDarkMode() {
    document.body.classList.add('dark-mode');
    localStorage.setItem(this.STORAGE_KEY, 'dark');
    this.updateToggleUI();
  }

  enableLightMode() {
    document.body.classList.remove('dark-mode');
    localStorage.setItem(this.STORAGE_KEY, 'light');
    this.updateToggleUI();
  }

  toggle() {
    if (this.isDarkMode()) {
      this.enableLightMode();
    } else {
      this.enableDarkMode();
    }
  }

  isDarkMode() {
    return document.body.classList.contains('dark-mode');
  }

  updateToggleUI() {
    const toggleBtn = document.getElementById('theme-toggle');
    if (!toggleBtn) return;

    const icon = toggleBtn.querySelector('.theme-icon');
    const text = toggleBtn.querySelector('.theme-text');

    if (this.isDarkMode()) {
      icon.textContent = '☀️';
      text.textContent = 'Light Mode';
    } else {
      icon.textContent = '🌙';
      text.textContent = 'Dark Mode';
    }
  }
}

// Export for use in app.js
window.ThemeManager = ThemeManager;
