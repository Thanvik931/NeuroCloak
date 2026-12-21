/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ledger: {
          bg: '#FFFFFF',
          panel: '#F3F5F7',
          ink: '#17202A',
          muted: '#52606D',
          line: '#D5DAE1',
          action: '#2447B3',
          'action-hover': '#1D3A94',
          approved: '#1F7A4D',
          flagged: '#A66300',
          blocked: '#B3261E',
        },
        primary: {
          DEFAULT: '#2447B3',
          hover: '#1D3A94',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
