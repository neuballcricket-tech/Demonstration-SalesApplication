import { forwardRef, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '../../lib/cn'
import { buttonStyles } from './buttonStyles'

export interface ButtonLinkProps extends LinkProps {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
}

/** A link to another page of the app that looks like a `Button`. */
export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(function ButtonLink(
  { variant = 'secondary', size = 'md', icon, className, children, ...rest },
  ref,
) {
  return (
    <Link
      ref={ref}
      className={cn('ui-button', `ui-button--${variant}`, `ui-button--${size}`, buttonStyles({ variant, size }), className)}
      {...rest}
    >
      {icon}
      {children}
    </Link>
  )
})
