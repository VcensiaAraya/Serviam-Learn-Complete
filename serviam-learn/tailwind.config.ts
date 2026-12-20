import type { Config } from 'tailwindcss';

// Serviam Learn identity (from the original site)
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#0b2559', 2: '#143b84' },
        sky: { DEFAULT: '#7cc4f5', light: '#e3f2fd' },
        brand: { green: '#19a862', bg: '#f4f9fd' },
      },
      borderRadius: { card: '18px' },
      boxShadow: { card: '0 4px 20px rgba(11,37,89,.08)' },
    },
  },
  plugins: [],
};
export default config;
