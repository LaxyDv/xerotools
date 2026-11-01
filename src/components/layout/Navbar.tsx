import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { siteContent } from "../../content";
import { AuthModal } from "../common/AuthModal";

export function Navbar() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalState, setAuthModalState] = useState<{
    isOpen: boolean;
    mode: "login" | "signup";
  }>({
    isOpen: false,
    mode: "signup",
  });

  const { nav, brand } = siteContent;

  const isActive = (path: string) => {
    if (path === "/") {
      return location.pathname === "/";
    }
    return location.pathname.startsWith(path);
  };

  return (
    <>
      <header className="sticky top-4 z-40 px-4 sm:px-6 w-full max-w-[1200px] mx-auto">
        <nav
          aria-label="Main Navigation"
          className="w-full bg-white border-2 border-[#0B0B14] rounded-2xl shadow-[6px_6px_0px_#0B0B14] px-5 sm:px-6 py-3 flex items-center justify-between"
        >
          {/* Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-1.5 select-none shrink-0 group"
          >
            <span className="text-2xl font-black text-[#0B0B14] tracking-tight">
              {brand.namePrefix}
            </span>
            <span className="bg-[#C8F751] text-[#0B0B14] font-black text-sm px-2 py-0.5 rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] tracking-tight">
              {brand.nameChip}
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-8">
            {nav.links.map((link) => {
              const active = isActive(link.path);
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`text-sm font-semibold transition-all relative py-1 ${
                    active
                      ? "text-[#0B0B14] font-extrabold after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[3px] after:bg-[#5B3DF5] after:rounded-full"
                      : "text-[#3B3D4D] hover:text-[#0B0B14]"
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}
          </div>

          {/* Desktop Right Side Actions */}
          <div className="hidden md:flex items-center gap-5">
            <button
              onClick={() => setAuthModalState({ isOpen: true, mode: "login" })}
              className="text-sm font-bold text-[#0B0B14] hover:text-[#5B3DF5] transition-colors cursor-pointer"
            >
              {nav.loginText}
            </button>

            <button
              onClick={() => setAuthModalState({ isOpen: true, mode: "signup" })}
              className="px-5 py-2 bg-[#5B3DF5] text-white font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[5px_5px_0px_#0B0B14] transition-all cursor-pointer"
            >
              {nav.ctaText}
            </button>
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex md:hidden items-center">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="w-10 h-10 rounded-xl bg-white border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center justify-center text-[#0B0B14] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </nav>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-3 w-full bg-white border-2 border-[#0B0B14] rounded-2xl shadow-[6px_6px_0px_#0B0B14] p-5 space-y-4">
            <div className="flex flex-col space-y-3">
              {nav.links.map((link) => {
                const active = isActive(link.path);
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`text-base font-bold py-1.5 px-2 rounded-lg transition-colors ${
                      active
                        ? "bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14]"
                        : "text-[#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {link.name}
                  </Link>
                );
              })}
            </div>

            <div className="pt-3 border-t-2 border-[#0B0B14] flex flex-col gap-2.5">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthModalState({ isOpen: true, mode: "login" });
                }}
                className="w-full py-2.5 text-center font-bold text-sm text-[#0B0B14] bg-[#EEF0F4] rounded-xl border-2 border-[#0B0B14]"
              >
                {nav.loginText}
              </button>

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthModalState({ isOpen: true, mode: "signup" });
                }}
                className="w-full py-2.5 text-center font-bold text-sm text-white bg-[#5B3DF5] rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
              >
                {nav.ctaText}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Interactive Auth Modal */}
      <AuthModal
        isOpen={authModalState.isOpen}
        mode={authModalState.mode}
        onClose={() => setAuthModalState({ isOpen: false, mode: "signup" })}
      />
    </>
  );
}
