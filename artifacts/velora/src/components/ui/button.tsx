import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { motion } from "framer-motion"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold" +
  " focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" +
  " disabled:pointer-events-none disabled:opacity-40" +
  " [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0" +
  " transition-all select-none relative overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground border border-primary-border" +
          " shadow-[0_2px_12px_rgba(0,0,0,0.16),0_1px_0_rgba(255,255,255,0.16)_inset]",
        destructive:
          "bg-destructive text-destructive-foreground border-destructive-border" +
          " shadow-[0_2px_12px_rgba(192,57,43,0.22)]",
        outline:
          "border [border-color:var(--button-outline)] shadow-xs active:shadow-none" +
          " backdrop-blur-sm",
        secondary:
          "border bg-secondary text-secondary-foreground border border-secondary-border",
        ghost: "border border-transparent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-10 px-5 py-2.5",
        sm: "min-h-8 rounded-full px-4 text-xs",
        lg: "min-h-12 rounded-full px-8 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, children, ...props }, ref) => {
    if (asChild) {
      const Comp = Slot
      return (
        <Comp
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          {...props}
        >
          {children}
        </Comp>
      )
    }

    return (
      <motion.button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref as any}
        whileTap={{ scale: 0.958, y: 0.5 }}
        transition={{
          scale: { type: "spring", stiffness: 600, damping: 28, mass: 0.6 },
          y: { duration: 0.06 },
        }}
        {...(props as any)}
      >
        {/* Top-edge highlight — convex glass lens */}
        {(variant === "default" || variant === undefined) && (
          <span
            className="absolute top-0 left-0 right-0 pointer-events-none"
            style={{
              height: "48%",
              background: "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, transparent 100%)",
              borderRadius: "9999px 9999px 0 0",
            }}
            aria-hidden="true"
          />
        )}
        {children}
      </motion.button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
