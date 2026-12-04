import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { makePost } from '../test/postFixtures'
import { PostCard } from './PostCard'

const renderCard = (post = makePost()) =>
  render(
    <MemoryRouter>
      <PostCard post={post} />
    </MemoryRouter>,
  )

describe('모집글 카드', () => {
  it('팀과 경기 정보를 한눈에 보여 주고 상세로 이어진다', () => {
    renderCard(makePost({ id: 7, distanceMeters: 1530 }))

    const card = screen.getByRole('link')
    expect(card).toHaveAttribute('href', '/posts/7')
    expect(card).toHaveTextContent('번개FC')
    expect(card).toHaveTextContent('매너 4.6')
    expect(card).toHaveTextContent('노쇼 1')
    expect(card).toHaveTextContent('당일 취소 2')
    expect(card).toHaveTextContent('서울 마포구 · 중급 · 11:11')
    expect(card).toHaveTextContent('12/6 일 06:00 – 08:00')
    expect(card).toHaveTextContent('손기정체육공원')
    expect(card).toHaveTextContent('1.5km')
    expect(card).toHaveTextContent('반반')
  })

  it('평가가 없는 팀은 점수 대신 안내를 보여 준다', () => {
    renderCard(makePost({ host: { ...makePost().host, mannerScore: null, reviewCount: 0 } }))

    expect(screen.getByRole('link')).toHaveTextContent('매너 평가 없음')
  })

  it('기준 위치가 없으면 거리를 보여 주지 않는다', () => {
    renderCard()

    expect(screen.getByRole('link')).not.toHaveTextContent('km')
  })
})
