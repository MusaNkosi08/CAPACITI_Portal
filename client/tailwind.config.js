/** @type {import('tailwindcss').Config} */
// Semantic colours read CSS variables (see src/assets/tokens.css) so one class
// works in light and dark mode. Brand colours are also exposed directly.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        capaciti: {
          navy: '#1B2240',
          'navy-soft': '#2A3360',
          'navy-deep': '#121831',
          coral: '#F04E45',
          'coral-strong': '#D3372E', // AA with white text (4.6:1)
          'coral-light': '#FF7A70',  // AA on navy (6:1)
          'coral-soft': '#FDE8E6',
          surface: '#FFFFFF',
          'surface-alt': '#F6F7FB',
          line: '#E4E7EF',
          muted: '#5A6279',
          'muted-dark': '#A0A6B8',
          success: '#1F9D55',
          'success-ink': '#177A42',
          warning: '#D97706',
          'warning-ink': '#B45309',
        },
        // Theme-aware semantic tokens
        page: v('c-page'),
        surface: v('c-surface'),
        'surface-alt': v('c-surface-alt'),
        line: v('c-line'),
        ink: v('c-ink'),
        muted: v('c-muted'),
        accent: v('c-accent'),        // coral for text/icons, AA in both modes
        'accent-bg': v('c-accent-bg'), // soft coral tint
        cta: v('c-cta'),              // button background
        good: v('c-good'),
        warn: v('c-warn'),
        bad: v('c-bad'),
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      fontSize: {
        display: ['28px', { lineHeight: '1.3', fontWeight: '700' }],
        title: ['20px', { lineHeight: '1.4', fontWeight: '600' }],
        body: ['15px', { lineHeight: '1.6' }],
        small: ['13px', { lineHeight: '1.5' }],
        tiny: ['11px', { lineHeight: '1.5' }],
      },
      borderRadius: {
        card: '14px',
        ctl: '10px',
        pill: '999px',
      },
      boxShadow: {
        soft: '0 1px 2px rgb(27 34 64 / 0.06), 0 4px 16px rgb(27 34 64 / 0.06)',
        lift: '0 2px 4px rgb(27 34 64 / 0.08), 0 12px 32px rgb(27 34 64 / 0.10)',
      },
      keyframes: {
        'slide-up': { from: { transform: 'translateY(8px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
      },
      animation: {
        'slide-up': 'slide-up 180ms ease-out',
      },
    },
  },
  plugins: [],
};
