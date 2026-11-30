import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function currentUser() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return null
  return prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, name: true, email: true, image: true, updatedAt: true },
  })
}

// Basic profile used by native clients and the profile page.
export async function GET() {
  try {
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    return NextResponse.json(user)
  } catch (error) {
    console.error('Get profile error:', error)
    return NextResponse.json({ error: '获取资料失败' }, { status: 500 })
  }
}

// Update display name and/or avatar key. Passing image: "" clears the avatar.
export async function PATCH(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: '请求参数无效' }, { status: 400 })
    }

    const data: { name?: string; image?: string | null } = {}

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 1 || body.name.trim().length > 40) {
        return NextResponse.json({ error: '昵称需为 1-40 个字符' }, { status: 400 })
      }
      data.name = body.name.trim()
    }

    if (body.image !== undefined) {
      if (body.image === null || body.image === '') {
        data.image = null
      } else if (typeof body.image !== 'string' || body.image.length > 500) {
        return NextResponse.json({ error: '头像地址无效' }, { status: 400 })
      } else {
        const value = body.image.trim()
        // Accept either an avatars/<id>/... key or an absolute http(s) URL.
        const isKey = /^avatars\/[^/]+\/[^/]+$/.test(value)
        let isURL = false
        try {
          const parsed = new URL(value)
          isURL = parsed.protocol === 'https:' || parsed.protocol === 'http:'
        } catch {
          isURL = false
        }
        if (!isKey && !isURL) {
          return NextResponse.json({ error: '头像地址无效' }, { status: 400 })
        }
        data.image = value
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: '没有需要更新的内容' }, { status: 400 })
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: { id: true, name: true, email: true, image: true, updatedAt: true },
    })
    return NextResponse.json(updated)
  } catch (error) {
    console.error('Update profile error:', error)
    return NextResponse.json({ error: '更新资料失败' }, { status: 500 })
  }
}
