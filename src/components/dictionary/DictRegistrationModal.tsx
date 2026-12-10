"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { BookPlus, Save, RotateCcw } from "lucide-react";
import { dictionaryService } from "@/services/dictionaryService";

interface DictRegistrationModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialSurface?: string;
    onSuccess?: (surface: string, reading: string) => void;
}

/** 선택한 표기와 읽기를 등록하는 사전 모달을 표시한다. 표기 입력을 갱신하며 유효한 제출은 대기 상태와 실패 여부를 반영한다. */
export default function DictRegistrationModal({
    isOpen,
    onClose,
    initialSurface = "",
    onSuccess
}: DictRegistrationModalProps) {
    const [surface, setSurface] = useState(initialSurface);
    const [reading, setReading] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState(false);
    const [mounted, setMounted] = useState(false);

    // 모달은 document.body에 붙이므로 브라우저에서 마운트된 후에만 연다.
    useEffect(() => {
        setMounted(true);
    }, []);

    // 본문에서 다른 표현을 선택하면 제출 전에 초기 표기를 새 선택으로 맞춘다.
    useEffect(() => {
        setSurface(initialSurface);
        setSubmitError(false);
    }, [initialSurface]);

    useEffect(() => {
        if (isOpen) setSubmitError(false);
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    const handleRegister = async () => {

        // 1. 유효성 검사
        const normalizedSurface = surface.trim();
        const normalizedReading = reading.trim();
        if (!normalizedSurface || !normalizedReading) return;

        setIsSubmitting(true);
        setSubmitError(false);
        try {

            // 2. 서비스 레이어 호출
            await dictionaryService.register(normalizedSurface, normalizedReading);

            if (onSuccess) {
                onSuccess(normalizedSurface, normalizedReading);
            }

            setSurface("");
            setReading("");

            onClose();
        } catch (error) {
            console.error(error);
            setSubmitError(true);
        } finally {
            setIsSubmitting(false);
        }
    };

    // 등록 동작을 준비한 뒤 모달을 독립된 Portal에 배치한다.
    return createPortal(
        <div className="fixed inset-0 z-9999 flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
            {/* 배경 클릭 시 닫기 */}
            <div className="absolute inset-0" onClick={onClose} />

            <div className="relative w-full max-w-sm bg-white dark:bg-zinc-900 rounded-[2.5rem] shadow-2xl border border-black/5 dark:border-white/10 p-8 animate-in zoom-in-95 duration-200">
                <div className="flex items-center gap-3 mb-6">
                    <BookPlus size={20} />
                    <h2 className="text-xl font-bold dark:text-white">사전 등록</h2>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-1.5 ml-1">Surface</label>
                        <input
                            autoFocus
                            value={surface}
                            onChange={(e) => setSurface(e.target.value)}
                            disabled={isSubmitting}
                            placeholder="ex) 漢字"
                            className="w-full px-5 py-3.5 bg-zinc-100 dark:bg-white/5 border-none rounded-2xl focus:ring-2 focus:ring-orange-500 transition-all dark:text-white"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-1.5 ml-1">Reading</label>
                        <input
                            value={reading}
                            onChange={(e) => setReading(e.target.value)}
                            disabled={isSubmitting}
                            placeholder="ex) かんじ"
                            className="w-full px-5 py-3.5 bg-zinc-100 dark:bg-white/5 border-none rounded-2xl focus:ring-2 focus:ring-orange-500 transition-all dark:text-white"
                        />
                    </div>
                </div>

                {submitError && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
                    사전 등록에 실패했습니다. 입력을 확인하고 다시 시도해 주세요.
                </p>}

                <div className="flex gap-2 mt-8">
                    <button onClick={onClose}
                        disabled={isSubmitting}
                        className="flex-1 py-4 text-sm font-bold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5 rounded-2xl transition-all">
                        Cancel
                    </button>
                    <button
                        onClick={handleRegister}
                        disabled={isSubmitting}
                        className="flex-2 py-4 bg-orange-500 text-white text-sm font-bold rounded-2xl shadow-lg shadow-orange-500/30 hover:bg-orange-600 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:bg-zinc-300"
                    >
                        {isSubmitting ? <RotateCcw size={18} className="animate-spin" /> : <Save size={18} />}
                        Register
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
