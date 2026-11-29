"use client";

import { useEffect, useRef, useState } from "react";

/** 선택적으로 켠 카메라는 현재 화면이 소유하며 화면을 나가면 정지한다. */
export function useStillCamera() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const requestNumber = useRef(0);
    const [status, setStatus] = useState<"closed" | "opening" | "open">("closed");
    const [ready, setReady] = useState(false);

    useEffect(() => () => {
        requestNumber.current += 1;
        streamRef.current?.getTracks().forEach((track) => track.stop());
    }, []);

    /** 현재 미리보기를 닫고 나중에 도착하는 권한 응답도 무효화한다. */
    function closeCamera() {
        requestNumber.current += 1;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
        setReady(false);
        setStatus("closed");
    }

    /** 사용자 동작에서만 마이크 없이 후면 카메라를 요청한다. */
    async function openCamera(): Promise<void> {
        const ticket = ++requestNumber.current;
        setStatus("opening");
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error("CAMERA_UNAVAILABLE");
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { facingMode: { ideal: "environment" } },
            });

            // 권한 창의 응답이 늦게 와도 닫힌 화면에서 카메라 스트림을 유지하지 않는다.
            const video = videoRef.current;
            if (ticket !== requestNumber.current || !video) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            streamRef.current = stream;
            video.srcObject = stream;
            setStatus("open");
        } catch (error) {
            if (ticket !== requestNumber.current) return;
            closeCamera();
            throw error;
        }
    }

    return { videoRef, status, ready, setReady, closeCamera, openCamera };
}
