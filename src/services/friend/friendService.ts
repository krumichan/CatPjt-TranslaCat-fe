import { apiClient } from "@/lib/apiClient";
import { parseResponseBody } from "@/services/common/responseParser";
import type { Friend, FriendApiResponse } from "@/types/social";

// 友だちの関係 ID と相手のプロフィールを画面モデルに写す。未設定の自己紹介は null にそろえる。
function toFriend(apiResponse: FriendApiResponse): Friend {
    return {
        id: apiResponse.id,
        friendUserId: apiResponse.friend.userId,
        publicId: apiResponse.friend.publicId,
        nickname: apiResponse.friend.nickname,
        profileImageUrl: apiResponse.friend.profileImageUrl,
        profileBackgroundImageUrl:
            apiResponse.friend.profileBackgroundImageUrl,
        bio: apiResponse.friend.bio ?? null,
        friendSince: apiResponse.createdAt,
    };
}

export const friendService = {
    getFriends: async (): Promise<Friend[]> => {
        const response = await apiClient("/friends", {
            method: "GET",
        });

        const body = await parseResponseBody<FriendApiResponse[]>(
            response,
            "Friend",
        );

        return body.map(toFriend);
    },

    deleteFriend: async (friendUserId: number): Promise<Friend> => {
        const response = await apiClient(`/friends/${friendUserId}`, {
            method: "DELETE",
        });

        return parseResponseBody<Friend>(response, "Friend");
    },
};
