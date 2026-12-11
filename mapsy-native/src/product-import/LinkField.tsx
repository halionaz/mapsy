import { useState } from 'react'
import { Keyboard, Text, View } from 'react-native'
import { router } from 'expo-router'
import { StyleSheet } from 'react-native-unistyles'

import { findProductUrl } from '@mapsy/core/product-import'
import { Button } from '@/ui/Button'
import { TextField } from '@/ui/TextField'
import { holdImportLink } from './shareLink'

export interface Filled {
  photos: number
  dailyLimitReached: boolean
}

interface LinkFieldProps {
  /** 방금 링크로 채웠다 — 맞는지 보라고 알린다. 사진을 하나도 받지 못했거나 오늘 판단을 다 썼으면 그것도. */
  filled: Filled | null
}

/** 채운 뒤의 안내. 화면에 보이는 것과 스크린 리더에 읽어 주는 것(`items/new`)이 같은 글이다. */
export function filledNotice({ photos, dailyLimitReached }: Filled): string {
  const notices = [
    dailyLimitReached
      ? '쇼핑몰에서 가져왔어요. 오늘은 자동 분류를 다 써서 페이지에 적힌 것만 채웠어요. 카테고리와 색을 확인해주세요.'
      : '쇼핑몰에서 가져왔어요. 이름과 카테고리가 맞는지 확인해주세요.',
  ]
  if (photos === 0) notices.push('사진은 받지 못해서 직접 추가해야 해요.')
  return notices.join(' ')
}

/**
 * 등록 폼 맨 위의 "쇼핑몰 링크로 채우기". 링크를 열면 링크 화면(`app/items/import`)이 페이지를
 * 보여주고, 다 읽으면 이 폼으로 돌아와 채운다. 공유 시트로 받은 글처럼 링크 앞뒤에 글이 붙어
 * 있어도 된다(`findProductUrl`).
 */
export function LinkField({ filled }: LinkFieldProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  function open() {
    const url = findProductUrl(text)
    if (!url) {
      setError('상품 페이지 주소(https://…)를 넣어주세요.')
      return
    }
    setError(null)
    setText('')
    // 열어 둔 채 떠나면 돌아왔을 때 키보드가 다시 올라와 채워진 폼을 가린다.
    Keyboard.dismiss()
    router.push({ pathname: '/items/import', params: { link: holdImportLink(url) } })
  }

  return (
    <View style={styles.root}>
      <TextField
        label="쇼핑몰 링크로 채우기"
        hint="상품 링크를 붙여넣으면 이름·사진·카테고리를 채워요"
        value={text}
        onChangeText={(next) => {
          setText(next)
          if (error) setError(null)
        }}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="https://"
        error={error}
      />
      <Button label="링크 열기" glyph="↗" onPress={open} disabled={text.trim() === ''} />
      {filled && (
        // 라이브 리전이 아니다 — 폼이 통째로 다시 붙어 Android가 읽지 않는다. `items/new`가 알린다.
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{filledNotice(filled)}</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.space(3),
  },
  notice: {
    paddingHorizontal: theme.space(3),
    paddingVertical: theme.space(2),
    borderRadius: theme.radii.field,
    backgroundColor: theme.colors.accent.subtle,
  },
  noticeText: {
    ...theme.text.caption,
    color: theme.colors.accent.text,
  },
}))
