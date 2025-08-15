import { forwardRef, type InputHTMLAttributes } from "react";

import { Icon, Input } from "@core/ui";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

const SearchInput = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <div className=" w-full">
        <Input
          type={type}
          className="bg-neutrals-100 h-[2.25rem] w-[15.5rem] rounded-[2.75rem] border border-none text-base disabled:cursor-not-allowed disabled:opacity-50"
          ref={ref}
          icon={<Icon name="Search" size="small" background="neutrals-100" color="text-400" />}
          {...props}
        />
      </div>
    );
  },
);

export default SearchInput;
