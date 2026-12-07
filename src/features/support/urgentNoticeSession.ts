const STORAGE_PREFIX = "translacat:support:urgent:closed:";
const LOCAL_EVENT = "translacat:support:urgent-closed";
const memoryClosed = new Set<string>();

export function urgentNoticeScope(owner: string, loginSessionId: string): string {
    return `${STORAGE_PREFIX}${encodeURIComponent(JSON.stringify([owner, loginSessionId]))}:`;
}

/** 같은 계정·로그인 세대에서 닫은 공지 ID를 모아 정렬된 스냅샷으로 반환한다. 브라우저 저장 실패 시 메모리를 사용한다. */
export function closedUrgentNoticeSnapshot(scope: string): string {
    const closed = new Set<string>();

    // 공지마다 별도 키를 사용해 여러 탭이 동시에 다른 공지를 닫아도 기록을 보존한다.
    for (const key of memoryClosed) {
        if (key.startsWith(scope)) {
            closed.add(key.slice(scope.length));
        }
    }

    // 같은 범위의 메모리 기록을 읽은 후 저장소의 탭 간 기록을 합친다. 중복된 닫기는 한 번만 표현한다.
    try {
        for (let index = 0; index < window.localStorage.length; index += 1) {
            const key = window.localStorage.key(index);

            if (key?.startsWith(scope) && window.localStorage.getItem(key) === "1") {
                closed.add(key.slice(scope.length));
            }
        }
    } catch {
        // 저장소 사용이 제한된 브라우저에서는 현재 화면의 닫기 동작을 유지한다.
    }

    return [...closed].sort().join(",");
}

/** 로그인 범위의 공지 한 건을 닫았다고 기록하고 현재 탭 구독자에게 변경을 알린다. */
export function closeUrgentNoticeForLogin(scope: string, noticeId: number): void {
    const key = `${scope}${noticeId}`;

    // 변경 이벤트 전에 기록부터 써야 갱신 구독자가 바로 닫힌 스냅샷을 읽을 수 있다.
    try {
        window.localStorage.setItem(key, "1");
    } catch {
        memoryClosed.add(key);
    }

    // storage 이벤트는 다른 탭에만 전달되므로 현재 탭에도 변경을 알린다.
    window.dispatchEvent(new Event(LOCAL_EVENT));
}

/** 현재 탭의 닫기 이벤트와 다른 탭의 저장소 변경을 구독하고 두 구독을 모두 끝내는 함수를 반환한다. */
export function subscribeUrgentNoticeClosures(scope: string, listener: () => void): () => void {
    // 다른 탭의 키는 현재 계정·세대 범위나 전체 지우기일 때만 재조회하도록 거른다.
    const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key.startsWith(scope)) {
            listener();
        }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCAL_EVENT, listener);

    return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(LOCAL_EVENT, listener);
    };
}
