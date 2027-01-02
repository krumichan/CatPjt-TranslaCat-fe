import { inform } from "@/components/common/PromptHost";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
    AccountBook,
    AccountBookEditFormValues,
    CreateAccountBookFormValues,
} from "@/types/accountBook";
import { UseQueryMutate } from "@/hooks/useQuery";
import { accountBookService } from "@/services/account-book/accountBookService";
import { accountBookMonthlyGoalService } from "@/services/account-book/accountBookMonthlyGoalService";
import { getCurrentYearMonth } from "@/utils/dateUtils";
import { isPositiveDecimal } from "@/utils/account-book/decimalInput";

type UseAccountBookListActionsProps = {
    mutateAccountBooks: UseQueryMutate<AccountBook[]>;
    mutateAccountBookCategoryOptions: UseQueryMutate<AccountBook[]>;
    openEditModal: (accountBook: AccountBook) => void;
    closeEditModal: () => void;
    deleteTargetAccountBook: AccountBook | null;
    closeDeleteConfirm: () => void;
};

/** 家計簿の作成・編集・削除と月次目標の更新をまとめ、対象モーダルと一覧キャッシュを同期する。 */
export function useAccountBookListActions({
    mutateAccountBooks,
    mutateAccountBookCategoryOptions,
    openEditModal,
    closeEditModal,
    deleteTargetAccountBook,
    closeDeleteConfirm,
}: UseAccountBookListActionsProps) {
    const t = useTranslations("AccountBook");
    const [isDeleting, setIsDeleting] = useState(false);

    /** 更新後の一覧と検索に依存しないカテゴリ候補を両方再取得する。 */
    const revalidateAccountBookList = async () => {
        await Promise.all([
            mutateAccountBooks((currentData) => currentData, true),
            mutateAccountBookCategoryOptions((currentData) => currentData, true),
        ]);
    };

    /** カテゴリを確定して家計簿を作り、正の目標額があれば当月分を保存する。通信エラーは通知して呼び出し元へ伝える。 */
    const handleCreateAccountBook = async (
        values: CreateAccountBookFormValues
    ) => {
        const category =
            values.categoryMode === "NEW"
                ? values.newCategoryName?.trim()
                : values.categoryName?.trim();

        if (!category) {
            return;
        }

        try {
            const createdAccountBook = await accountBookService.register({
                name: values.name,
                description: values.description,
                category,
                currencyCode: values.currencyCode,
            });


            // 月次目標に作成済みの家計簿 ID が必要なので、登録が成功してから保存する。
            if (
                values.expenseGoalAmount != null &&
                isPositiveDecimal(String(values.expenseGoalAmount))
            ) {
                const { year, month } = getCurrentYearMonth();

                await accountBookMonthlyGoalService.saveMonthlyGoal(
                    createdAccountBook.id,
                    {
                        year,
                        month,
                        goalAmount: values.expenseGoalAmount,
                    }
                );
            }

            await revalidateAccountBookList();
        } catch (error) {
            console.error(error);
            inform(t("messages.createFailed"));
            throw error;
        }
    };

    /** 当月の目標を含めて編集画面を開く。目標を取得できない場合も通知した上で編集できるようにする。 */
    const handleEdit = async (accountBook: AccountBook) => {
        const { year, month } = getCurrentYearMonth();

        try {
            const monthlyGoal =
                await accountBookMonthlyGoalService.getMonthlyGoal(
                    accountBook.id,
                    year,
                    month
                );

            openEditModal({
                ...accountBook,
                expenseGoalAmount: monthlyGoal.goalAmount ?? null,
            });
        } catch (error) {
            console.error(error);
            inform(t("messages.loadMonthlyGoalFailed"));
            openEditModal({
                ...accountBook,
                expenseGoalAmount: null,
            });
        }
    };

    /** 家計簿本体と当月の目標を順に更新する。更新後は画面を閉じて一覧を再取得し、失敗時は例外を返す。 */
    const handleUpdateAccountBook = async (
        accountBookId: number,
        values: AccountBookEditFormValues
    ) => {
        const {
            expenseGoalAmount,
            shouldDeleteMonthlyGoal,
            ...accountBookUpdateRequest
        } = values;

        try {
            const updatedAccountBook = await accountBookService.update(
                accountBookId,
                accountBookUpdateRequest
            );

            // 本体の保存を確認してから、目標を保存するか明示的に削除するかを判定する。
            const { year, month } = getCurrentYearMonth();

            if (
                expenseGoalAmount != null &&
                isPositiveDecimal(String(expenseGoalAmount))
            ) {
                await accountBookMonthlyGoalService.saveMonthlyGoal(
                    accountBookId,
                    {
                        year,
                        month,
                        goalAmount: expenseGoalAmount,
                    }
                );
            } else if (shouldDeleteMonthlyGoal) {
                await accountBookMonthlyGoalService.deleteMonthlyGoal(
                    accountBookId,
                    year,
                    month
                );
            }

            await mutateAccountBooks((currentData) => {
                if (!currentData) {
                    return [updatedAccountBook];
                }

                return currentData.map((accountBook) =>
                    accountBook.id === accountBookId
                        ? {
                            ...updatedAccountBook,
                            expenseGoalAmount,
                        }
                        : accountBook
                );
            }, false);

            closeEditModal();
            await revalidateAccountBookList();
        } catch (error) {
            console.error(error);
            inform(t("messages.updateFailed"));
            throw error;
        }
    };

    const handleCloseDeleteConfirm = () => {
        if (isDeleting) {
            return;
        }

        closeDeleteConfirm();
    };

    /** 選択した家計簿の削除を依頼する。削除成功後にだけ一覧と確認画面を更新し、失敗は画面で通知する。 */
    const handleConfirmDelete = async () => {
        if (!deleteTargetAccountBook || isDeleting) {
            return;
        }

        const accountBookId = deleteTargetAccountBook.id;

        try {
            setIsDeleting(true);

            // 削除がサーバーで確定するまで現在の一覧を保ち、失敗で行が見えなくなるのを防ぐ。
            await accountBookService.remove(accountBookId);

            await mutateAccountBooks((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (accountBook) => accountBook.id !== accountBookId
                );
            }, false);

            closeDeleteConfirm();
            await revalidateAccountBookList();
        } catch (error) {
            console.error(error);
            inform(t("messages.deleteFailed"));
        } finally {
            setIsDeleting(false);
        }
    };

    return {
        isDeleting,
        handleCreateAccountBook,
        handleEdit,
        handleUpdateAccountBook,
        handleCloseDeleteConfirm,
        handleConfirmDelete,
    };
}
