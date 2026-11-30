import { motion } from 'motion/react';

export default function LoadingOverlay({
  message = 'Loading podcasts gallery...',
}: {
  message?: string;
}) {
  return (
    <div className="absolute inset-0 z-40 bg-[#07080d] flex items-center justify-center pointer-events-none w-full">
      <div className="text-center w-full px-4">
        <div className="h-8 relative flex items-center justify-center w-full">
          <motion.p
            initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.4 }}
            className="text-zinc-400 font-mono text-xs tracking-widest uppercase"
          >
            {message}
          </motion.p>
        </div>
      </div>
    </div>
  );
}
