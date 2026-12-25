/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1280px',
      },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ["'Bricolage Grotesque'", 'Inter', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'monospace'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          dark: 'var(--color-violet-dark)',
          tint: 'var(--color-violet-tint)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          tint: 'var(--color-danger-tint)',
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
        marker: {
          DEFAULT: 'var(--color-marker)',
          tint: 'var(--color-marker-tint)',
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
        paper: 'var(--color-paper)',
        ink: 'var(--color-ink)',
        stone: 'var(--color-stone)',
        line: 'var(--color-line)',
        'border-subtle': 'var(--color-border-subtle)',
        'border-row': 'var(--color-border-row)',
        'surface-warm': 'var(--color-surface-warm)',
        'surface-hover': 'var(--color-surface-hover)',
        'surface-nav': 'var(--color-surface-nav)',
        'marker-text': 'var(--color-marker-text)',
        'marker-dot': 'var(--color-marker-dot)',
        'marker-border': 'var(--color-marker-border)',
        'marker-bg-soft': 'var(--color-marker-bg-soft)',
        'violet-border-soft': 'var(--color-violet-border-soft)',
        'violet-bg-soft': 'var(--color-violet-bg-soft)',
        'preview-bg': 'var(--color-preview-bg)',
        'preview-border': 'var(--color-preview-border)',
        'preview-line': 'var(--color-preview-line)',
        'preview-text': 'var(--color-preview-text)',
        'preview-muted': 'var(--color-preview-muted)',
      },
      borderRadius: {
        xl: 'var(--radius-xl)',
        lg: 'var(--radius-lg)',
        md: 'var(--radius-md)',
        sm: 'var(--radius-sm)',
        pin: 'var(--radius-pin)',
      },
      boxShadow: {
        float: 'var(--shadow-float)',
        card: 'var(--shadow-card)',
      },
      keyframes: {
        'card-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        'card-in': 'card-in 180ms ease-out',
      },
    },
  },
  plugins: [],
};
