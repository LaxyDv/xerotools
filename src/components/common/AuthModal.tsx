import { useState, type FormEvent } from "react";
import { X, Sparkles, CheckCircle2 } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: "login" | "signup";
}

export function AuthModal({ isOpen, onClose, mode = "signup" }: AuthModalProps) {
  const [username, setUsername] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setSubmitted(true);
    setTimeout(() => {
      onClose();
      setSubmitted(false);
    }, 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0B14]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-8 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 w-9 h-9 rounded-full bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center font-bold text-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:rotate-90 transition-transform cursor-pointer"
        >
          <X className="w-5 h-5 stroke-[2.5]" />
        </button>

        {submitted ? (
          <div className="py-8 text-center flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center mb-4 shadow-[4px_4px_0px_#0B0B14]">
              <CheckCircle2 className="w-8 h-8 text-[#0B0B14] stroke-[2.5]" />
            </div>
            <h3 className="text-2xl font-black text-[#0B0B14] mb-2 tracking-tight">
              Welcome, {username}!
            </h3>
            <p className="text-[#3B3D4D] text-sm">
              Guest session created. 100 free XQD Coins added to your guest wallet.
            </p>
          </div>
        ) : (
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0B0B14] text-[#C8F751] font-mono text-xs font-bold rounded-md border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] mb-4">
              <Sparkles className="w-3.5 h-3.5 text-[#C8F751]" />
              <span>GUEST ACCESS</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0B0B14] mb-2 tracking-tight">
              {mode === "login" ? "Welcome back" : "Get started with XeroTools"}
            </h3>
            <p className="text-[#3B3D4D] text-sm mb-6">
              No email or password needed. Simply choose a guest handle to save your tool preferences and collect daily XQD coins.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14] mb-1.5">
                  Guest Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. creative_creator"
                  className="w-full px-4 py-3 bg-[#EEF0F4] rounded-xl border-2 border-[#0B0B14] font-medium text-[#0B0B14] placeholder-[#3B3D4D]/50 focus:outline-hidden focus:bg-white focus:shadow-[4px_4px_0px_#5B3DF5] transition-all"
                />
              </div>

              <div className="p-3 bg-[#EEF0F4] rounded-xl border-2 border-[#0B0B14] text-xs text-[#3B3D4D] flex items-start gap-2">
                <span className="font-bold text-[#5B3DF5]">Note:</span>
                <span>We never store personal data. Your guest account is stored locally in your browser storage.</span>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 px-6 bg-[#5B3DF5] text-white font-bold rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer"
              >
                {mode === "login" ? "Continue as Guest" : "Start Using Tools Free"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
