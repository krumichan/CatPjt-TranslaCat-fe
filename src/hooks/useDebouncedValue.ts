import { useEffect, useState } from "react";

/** 初回は受け取った値を返し、以後は変更が指定ミリ秒続いたときに返却値を更新する。 */
export function useDebouncedValue<T>(value: T, delay = 300) {
    const [debouncedValue, setDebouncedValue] = useState(value);

    // 新しい値が来たときは古いタイマーを解除し、最後の値だけを反映する。
    useEffect(() => {
        const timerId = window.setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        return () => {
            window.clearTimeout(timerId);
        };
    }, [value, delay]);

    return debouncedValue;
}
