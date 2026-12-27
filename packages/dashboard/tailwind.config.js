/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      maxWidth: {
        page: '1384px',
      },
      fontFamily: {
        sans: 'var(--font-ui)',
        display: ['var(--font-display)', { fontFeatureSettings: 'normal' }],
        mono: 'var(--font-code)',
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background) / <alpha-value>)',
        foreground: 'hsl(var(--foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          dark: 'var(--color-violet-dark)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          tint: 'var(--color-danger-tint)',
          line: 'var(--color-danger-line)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        /* Nudge semantic tokens */
        violet: {
          text: 'var(--color-violet-text)',
          soft: 'var(--color-violet-soft)',
          tint: 'var(--color-violet-tint)',
          wash: 'var(--color-violet-wash)',
          line: 'var(--color-violet-line)',
        },
        marker: {
          DEFAULT: 'var(--color-marker)',
          foreground: 'var(--color-on-marker)',
          tint: 'var(--color-marker-tint)',
          line: 'var(--color-marker-line)',
        },
        success: {
          DEFAULT: 'var(--color-success)',
          tint: 'var(--color-success-tint)',
        },
        google: {
          blue: 'var(--color-google-blue)',
          green: 'var(--color-google-green)',
          yellow: 'var(--color-google-yellow)',
          red: 'var(--color-google-red)',
        },
        faint: 'var(--color-faint)',
        'line-soft': 'var(--color-line-soft)',
        'line-row': 'var(--color-line-row)',
      },
      borderRadius: {
        pin: 'var(--radius-pin)',
      },
      boxShadow: {
        float: 'var(--shadow-float)',
        press: 'var(--shadow-press)',
        'press-sm': 'var(--shadow-press-sm)',
      },
      keyframes: {
        'card-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'none' },
        },
        // The dialog is centred with a transform, so keep it while it moves.
        'dialog-in': {
          from: { opacity: '0', transform: 'translate(-50%, calc(-50% + 8px))' },
        },
        // Spinner blocks, and stand-ins for text.
        wait: {
          '0%': { opacity: '1' },
          '50%, 100%': { opacity: '.2' },
        },
        breathe: {
          '50%': { opacity: '.4' },
        },
        appear: {
          from: { opacity: '0' },
        },
        blink: {
          '50%': { opacity: '.35' },
        },
      },
      animation: {
        'card-in': 'card-in 180ms ease-out',
        'dialog-in': 'dialog-in 180ms ease-out',
        wait: 'wait 1s steps(1) infinite',
        breathe: 'breathe 1.6s ease-in-out infinite',
        appear: 'appear 160ms ease-out 140ms backwards',
        blink: 'blink 1.2s steps(2, jump-none) infinite',
      },
    },
  },
  plugins: [],
};
