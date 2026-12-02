import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../app/theme'

export default function ThemeToggle({ iconSize = 18 }) {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'light' ? 'dark' : 'light'

  return (
    <button
      className="icon-button theme-toggle"
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
    >
      {theme === 'light' ? <Moon size={iconSize} /> : <Sun size={iconSize} />}
    </button>
  )
}
