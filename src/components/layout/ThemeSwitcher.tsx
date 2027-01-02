import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/** 테마 전환은 기존 설정을 유지하고 아이콘만 표시한다. */
export default function ThemeSwitcher() {
    const [mounted, setMounted] = useState(false);
    const { resolvedTheme: theme, setTheme } = useTheme();

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMounted(true);
    }, []);

    if (!mounted) {
        return <div className="p-2 w-9 h-9" />;
    }

    return (
        <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            type="button"
            className="tc-theme transition-colors active:scale-95 group"
            aria-label="Toggle Theme" aria-pressed={theme === "dark"}
        >
            {theme === "dark" ? (
                <Moon size={20} className="text-blue-400 fill-blue-400/10 transition-transform group-hover:-rotate-12" />
            ) : (
                <Sun size={20} className="text-orange-500 fill-orange-500/10 transition-transform group-hover:rotate-45" />
            )}
        </button>
    );
}
