'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Loader2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AvatarCropper } from '@/components/AvatarCropper'


interface Profile {
  id: string
  name: string | null
  email: string | null
  image: string | null
}

const ALLOWED_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif']

export function ProfileForm() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [name, setName] = useState('')
  const [avatarVersion, setAvatarVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [cropping, setCropping] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [oldPassword, setOldPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changing, setChanging] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/user', { cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error || '获取个人资料失败')
        return
      }
      setProfile(data)
      setName(data.name || '')
    } catch {
      setError('获取个人资料失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function patch(body: Record<string, unknown>): Promise<Profile | null> {
    const res = await fetch('/api/user', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new Error(data?.error || '保存失败')
    return data as Profile
  }

  async function saveName() {
    if (!name.trim()) {
      setError('昵称不能为空')
      return
    }
    setError('')
    setSaving(true)
    try {
      const updated = await patch({ name: name.trim() })
      if (updated) setProfile(updated)
      setNotice('资料已保存')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function uploadCropped(blob: Blob, ext: string) {
    setError('')
    setUploading(true)
    try {
      const ticketRes = await fetch('/api/user/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ext }),
      })
      const ticket = await ticketRes.json().catch(() => null)
      if (!ticketRes.ok) throw new Error(ticket?.error || '获取上传凭证失败')

      const form = new FormData()
      form.append('file', blob, `avatar.${ext}`)
      form.append('token', ticket.token)
      form.append('key', ticket.key)
      const uploadRes = await fetch(ticket.uploadUrl, { method: 'POST', body: form })
      if (!uploadRes.ok) throw new Error('图片上传失败，请重试')

      const updated = await patch({ image: ticket.key })
      if (updated) setProfile(updated)
      setAvatarVersion((v) => v + 1)
      setNotice('头像已更新')
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传头像失败')
    } finally {
      setUploading(false)
      setPendingFile(null)
      setCropping(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function pickAvatar(file: File) {
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    if (!ALLOWED_EXT.includes(ext)) {
      setError('仅支持 png / jpg / webp / gif 图片')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('原图不能超过 8MB')
      return
    }
    setError('')
    setPendingFile(file)
    setCropping(true)
  }

  async function removeAvatar() {
    const key = profile?.image
    setError('')
    try {
      const updated = await patch({ image: '' })
      if (updated) setProfile(updated)
      if (key?.startsWith('avatars/')) {
        await fetch(`/api/user/avatar?key=${encodeURIComponent(key)}`, { method: 'DELETE' })
      }
      setAvatarVersion((v) => v + 1)
      setNotice('头像已移除')
    } catch (e) {
      setError(e instanceof Error ? e.message : '移除头像失败')
    }
  }

  async function changePassword() {
    if (!oldPassword) {
      setError('请输入当前密码')
      return
    }
    if (password.length < 6) {
      setError('新密码长度至少为6位')
      return
    }
    if (password !== confirmPassword) {
      setError('两次输入的新密码不一致')
      return
    }
    setError('')
    setChanging(true)
    try {
      const res = await fetch('/api/user/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPassword, newPassword: password }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || '修改密码失败')
      setOldPassword('')
      setPassword('')
      setConfirmPassword('')
      setNotice('密码已修改')
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改密码失败')
    } finally {
      setChanging(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">个人资料</h2>
        <p className="text-muted-foreground">管理你的账号信息与登录密码</p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-background p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-primary/30 bg-background p-3 text-sm text-primary">
          {notice}
        </p>
      )}

      <div className="rounded-lg border bg-card p-6 shadow-sm">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> 加载中…
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                aria-label="更换头像"
                title="点击更换头像"
                className="group relative h-16 w-16 shrink-0 rounded-full ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-primary/10">
                  {profile?.image ? (
                    <img
                      src={`/api/user/avatar?t=${avatarVersion}`}
                      alt="头像"
                      className="h-16 w-16 object-cover"
                    />
                  ) : (
                    <User className="h-7 w-7" />
                  )}
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-background bg-foreground text-background shadow-sm">
                  {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium">{profile?.name || '用户'}</p>
                <p className="truncate text-sm text-muted-foreground">{profile?.email}</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) pickAvatar(file)
                  }}
                />
                {profile?.image && (
                  <button
                    type="button"
                    onClick={() => void removeAvatar()}
                    className="mt-2 text-xs text-muted-foreground transition-colors hover:text-destructive"
                  >
                    移除头像
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 space-y-2">
              <Label htmlFor="profile-name">昵称</Label>
              <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
              <Button onClick={() => void saveName()} disabled={saving}>保存资料</Button>
            </div>
          </>
        )}
      </div>

      <div className="space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h2 className="text-base font-semibold">修改密码</h2>
        <div className="space-y-2">
          <Label htmlFor="old-password">当前密码</Label>
          <Input
            id="old-password"
            type="password"
            autoComplete="current-password"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            placeholder="请输入当前密码"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-password">新密码</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 6 位"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">确认新密码</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="再次输入新密码"
          />
        </div>
        <Button onClick={() => void changePassword()} disabled={changing}>
          {changing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          修改密码
        </Button>
        <p className="text-xs text-muted-foreground">
          修改密码需要验证当前密码，修改后请使用新密码登录。
        </p>
      {pendingFile && (
        <AvatarCropper
          file={pendingFile}
          open={cropping}
          onClose={() => {
            setCropping(false)
            setPendingFile(null)
            if (fileRef.current) fileRef.current.value = ''
          }}
          onCropped={(blob, ext) => void uploadCropped(blob, ext)}
        />
      )}
      </div>

    </div>
  )
}
