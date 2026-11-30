import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getUploadToken, getUploadUrl, getPrivateUrl, deleteFile } from '@/lib/qiniu'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif'])

async function currentUser() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return null
  return prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, image: true },
  })
}

// Issue a one-shot Qiniu upload token for an avatar image. The server owns the
// key so a user cannot write into another user's directory.
export async function POST(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

    const body = await request.json().catch(() => null)
    const ext = typeof body?.ext === 'string' ? body.ext.toLowerCase().replace(/^\./, '') : ''
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json({ error: '仅支持 png / jpg / webp / gif 图片' }, { status: 400 })
    }

    const { randomUUID } = await import('node:crypto')
    const key = `avatars/${user.id}/${randomUUID()}.${ext}`
    return NextResponse.json({
      token: getUploadToken(key),
      key,
      uploadUrl: getUploadUrl(),
      url: '/api/user/avatar',
    })
  } catch (error) {
    console.error('Avatar ticket error:', error)
    return NextResponse.json({ error: '获取上传凭证失败' }, { status: 500 })
  }
}

// Serve the current user's avatar. Stored keys are turned into signed Qiniu
// URLs; legacy OAuth avatars are absolute URLs and redirect directly.
export async function GET() {
  try {
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    if (!user.image) return NextResponse.json({ error: '尚未设置头像' }, { status: 404 })

    if (/^https?:\/\//i.test(user.image)) {
      return NextResponse.redirect(user.image)
    }
    return NextResponse.redirect(getPrivateUrl(user.image, 3600))
  } catch (error) {
    console.error('Get avatar error:', error)
    return NextResponse.json({ error: '获取头像失败' }, { status: 500 })
  }
}

// Discard an avatar object that was uploaded but never saved as the profile.
export async function DELETE(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const key = new URL(request.url).searchParams.get('key') || ''
    const prefix = `avatars/${user.id}/`
    const rest = key.startsWith(prefix) ? key.slice(prefix.length) : ''
    if (!rest || rest.includes('/') || rest.includes('\\') || rest.includes('..')) {
      return NextResponse.json({ error: '无权删除该头像' }, { status: 403 })
    }
    await deleteFile(key)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Discard avatar error:', error)
    return NextResponse.json({ error: '删除头像失败' }, { status: 502 })
  }
}
