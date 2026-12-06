const giroTailwindConfig = {
  theme: {
    extend: {
      colors: {
        giro: {
          orange: '#F96302',
          'orange-hover': '#DF5600',
          'orange-text': '#B84300',
          'orange-action': '#C2410C',
          'orange-action-hover': '#A83608',
          'orange-soft': '#FFF3EB',
          petrol: '#0B3B3C',
          'petrol-hover': '#082D2E',
          'petrol-soft': '#E8F2F2',
          bg: '#F4F6F8',
          surface: '#FFFFFF',
          border: '#E2E8F0',
          text: '#0F172A',
          'text-muted': '#475569',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
};

if (typeof window !== 'undefined') {
  window.tailwind = window.tailwind || {};
  window.tailwind.config = giroTailwindConfig;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = giroTailwindConfig;
}
