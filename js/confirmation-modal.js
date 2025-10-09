/**
 * Confirmation Modal
 * Promise-based custom confirmation dialog to replace browser confirm()
 */

class ConfirmationModal {
    constructor() {
        this.modal = null;
        this.overlay = null;
        this.resolve = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'confirmation-overlay';
        this.overlay.style.display = 'none';

        // Create modal container
        this.modal = document.createElement('div');
        this.modal.className = 'confirmation-modal';
        this.modal.innerHTML = `
            <div class="confirmation-header">
                <h3 class="confirmation-title"></h3>
                <button class="confirmation-close" aria-label="Close">&times;</button>
            </div>
            <div class="confirmation-body">
                <p class="confirmation-message"></p>
            </div>
            <div class="confirmation-footer">
                <button class="confirmation-cancel-btn"></button>
                <button class="confirmation-confirm-btn"></button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
        // Close button
        const closeBtn = this.modal.querySelector('.confirmation-close');
        closeBtn.addEventListener('click', () => this.close(false));

        // Cancel button
        const cancelBtn = this.modal.querySelector('.confirmation-cancel-btn');
        cancelBtn.addEventListener('click', () => this.close(false));

        // Confirm button
        const confirmBtn = this.modal.querySelector('.confirmation-confirm-btn');
        confirmBtn.addEventListener('click', () => this.close(true));

        // Click outside to close
        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) {
                this.close(false);
            }
        });

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.overlay.style.display === 'flex') {
                this.close(false);
            }
        });
    }

    show(title, message, confirmText = 'Confirm', cancelText = 'Cancel', options = {}) {
        return new Promise((resolve) => {
            this.resolve = resolve;

            // Set content
            this.modal.querySelector('.confirmation-title').textContent = title;

            // Support HTML in message if specified
            const messageEl = this.modal.querySelector('.confirmation-message');
            if (options.isHtml) {
                messageEl.innerHTML = message;
            } else {
                messageEl.textContent = message;
            }

            this.modal.querySelector('.confirmation-confirm-btn').textContent = confirmText;

            // Hide cancel button if cancelText is empty
            const cancelBtn = this.modal.querySelector('.confirmation-cancel-btn');
            if (cancelText === '') {
                cancelBtn.style.display = 'none';
            } else {
                cancelBtn.style.display = '';
                cancelBtn.textContent = cancelText;
            }

            // Show modal
            this.overlay.style.display = 'flex';

            // Trigger animation
            setTimeout(() => {
                this.overlay.classList.add('visible');
            }, 10);

            // Focus confirm button
            setTimeout(() => {
                this.modal.querySelector('.confirmation-confirm-btn').focus();
            }, 100);
        });
    }

    close(confirmed) {
        // Hide with animation
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';

            // Resolve the promise
            if (this.resolve) {
                this.resolve(confirmed);
                this.resolve = null;
            }
        }, 200);
    }
}

// Initialize and expose globally
window.confirmModal = new ConfirmationModal();
