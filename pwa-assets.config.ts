import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Генерація іконок з public/logo.svg: `npm run icons`.
// Логотип уже має помаранчевий фон на всю площу, тож відступи не потрібні
// (інакше iPhone покаже іконку з білою рамкою).
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    apple: { sizes: [180], padding: 0 },
    maskable: { sizes: [512], padding: 0 },
  },
  images: ['public/logo.svg'],
})
