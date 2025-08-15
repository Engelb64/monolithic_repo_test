type SectionHeaderProps = {
  title: string;
};

const SectionHeader = ({ title }: SectionHeaderProps) => {
  return <h4 className="!m-0 text-lg font-bold">{title}</h4>;
};

export default SectionHeader;
