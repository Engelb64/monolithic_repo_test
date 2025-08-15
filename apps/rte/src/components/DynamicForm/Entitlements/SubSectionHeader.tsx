type SubSectionHeaderProps = {
  title: string;
};

const SubSectionHeader = ({ title }: SubSectionHeaderProps) => (
  <h5 className="m-0 text-base font-semibold text-[#6C7580]">{title}</h5>
);

export default SubSectionHeader;
