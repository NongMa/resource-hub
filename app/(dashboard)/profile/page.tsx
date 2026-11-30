'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { DashboardLayout } from '../DashboardLayout'
import { ProfileForm } from '@/components/ProfileForm'

export default function ProfilePage() {
  const { status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login')
  }, [status, router])

  return (
    <DashboardLayout
      currentFolderId={null}
      onNavigateToFolder={() => router.push('/files')}
      active="profile"
    >
      <ProfileForm />
    </DashboardLayout>
  )
}
