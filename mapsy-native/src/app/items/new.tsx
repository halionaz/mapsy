import { View } from 'react-native'
import { router } from 'expo-router'
import { StyleSheet } from 'react-native-unistyles'

import { useCurrentUserId } from '@mapsy/core/auth'
import { useCreateItem } from '@mapsy/core/item'
import { newId } from '@mapsy/core/lib'
import { ItemForm, type ItemFormValues } from '@/item-form/ItemForm'
import { EmptyState } from '@/ui/EmptyState'

/**
 * 옷 등록 — 웹의 `pages/item-new`(PRD §6.2).
 *
 * 내면 기다리지 않고 바로 옷장으로 돌아간다. 업로드는 core의 대기열이 뒤에서 하고, 옷장에는 그동안
 * "올리는 중" 카드가 보인다. 실패하면 그 카드에 재시도·버리기가 붙는다(PRD §8.5).
 */
export default function ItemNewScreen() {
  const userId = useCurrentUserId()
  const create = useCreateItem()

  if (!userId) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="등록은 아직 할 수 없어요"
          description="Supabase가 연결되지 않은 미리보기 모드예요. 화면은 둘러볼 수 있어요."
        />
      </View>
    )
  }

  function submit({ photos, photosChanged: _changed, ...draft }: ItemFormValues) {
    if (!userId) return
    create.mutate({
      pending: {
        tempId: newId(),
        draft,
        // 새 옷에는 저장된 사진이 없다.
        photos: photos.flatMap((entry) => (entry.kind === 'picked' ? [entry.photo] : [])),
        userId,
        state: 'uploading',
      },
    })
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return <ItemForm submitLabel="등록" onSubmit={submit} />
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
}))
