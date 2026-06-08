import { motion } from "framer-motion";

/* iOS 26-quality spring constants */
const IOS_SPRING = { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.85 };
const IOS_EASE = [0.25, 0.46, 0.45, 0.94] as const;
const IOS_SPRING_OVERSHOOT = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.9 };

const pageVariants = {
  initial: { opacity: 0, y: 18, scale: 0.986, filter: "blur(3px)" },
  animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
  exit:    { opacity: 0, y: -10, scale: 0.988, filter: "blur(2px)" },
};

const pageTransition = {
  opacity: { duration: 0.28, ease: IOS_EASE },
  y:       IOS_SPRING,
  scale:   { duration: 0.35, ease: IOS_EASE },
  filter:  { duration: 0.22, ease: IOS_EASE },
};

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={pageTransition}
      className={className}
      style={{ willChange: "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}

/* Stagger container — children cascade in with spring physics */
export function StaggerContainer({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{
        hidden: { opacity: 0 },
        show: {
          opacity: 1,
          transition: {
            staggerChildren: 0.048,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* Stagger item — each child springs up */
export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.978 },
        show: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            ...IOS_SPRING_OVERSHOOT,
            opacity: { duration: 0.25, ease: IOS_EASE },
          },
        },
      }}
      className={className}
      style={{ willChange: "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}

/* Fade in — smooth and refined */
export function FadeIn({
  children,
  delay = 0,
  className,
  fromY = 10,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  fromY?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: fromY, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        opacity: { duration: 0.28, delay, ease: IOS_EASE },
        y: { ...IOS_SPRING, delay },
        scale: { duration: 0.30, delay, ease: IOS_EASE },
      }}
      className={className}
      style={{ willChange: "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}

/* Spring pop — for modals and toasts */
export function SpringPop({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.88, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 8 }}
      transition={{
        opacity: { duration: 0.22, delay, ease: IOS_EASE },
        scale: { type: "spring", stiffness: 500, damping: 30, mass: 0.7, delay },
        y: { type: "spring", stiffness: 500, damping: 30, delay },
      }}
      className={className}
      style={{ willChange: "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}

/* Slide up sheet — for bottom sheets */
export function SlideUpSheet({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ y: "100%", opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100%", opacity: 0 }}
      transition={{
        y: { type: "spring", stiffness: 340, damping: 36, mass: 1.0 },
        opacity: { duration: 0.20, ease: IOS_EASE },
      }}
      className={className}
      style={{ willChange: "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}
