import { LanguageSwitcher } from '@/components/language-switcher'
import { BrandMark } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Card, CardContent } from '@/components/ui/card'
import { useBrand } from '@/hooks/use-brand'
import { useI18n } from '@/i18n'

/** Centered brand + card layout shared by the sign-in and password-reset pages. */
export function AuthShell({ children, subtitle, wide }: { children: React.ReactNode; subtitle?: string; wide?: boolean }) {
  const { t } = useI18n()
  const { name } = useBrand()
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-clip p-4">
      <div
        aria-hidden
        className="graticule pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_55%_at_50%_42%,black,transparent_80%)]"
      />
      <div
        aria-hidden
        className="bg-primary/25 pointer-events-none absolute -top-32 -left-24 size-[32rem] rounded-full opacity-60 blur-[130px] dark:opacity-50"
      />
      <div
        aria-hidden
        className="bg-primary/15 pointer-events-none absolute -right-24 -bottom-32 size-[28rem] rounded-full opacity-60 blur-[130px] dark:opacity-40"
      />
      <div className="absolute top-4 right-4 z-10 flex items-center gap-1">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <div className={wide ? 'relative w-full max-w-md' : 'relative w-full max-w-sm'}>
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandMark className="shadow-raised size-12 rounded-2xl" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="text-muted-foreground text-sm">{subtitle ?? t('login.subtitle')}</p>
          </div>
        </div>
        <Card className="glass shadow-pop rounded-3xl border-border py-6 sm:py-7">
          <CardContent className="px-6">{children}</CardContent>
        </Card>
      </div>
    </div>
  )
}
