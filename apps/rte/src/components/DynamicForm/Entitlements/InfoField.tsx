import FieldLabel from "./FieldLabel";

type InfoFieldProps = {
  label: string;
  value: string;
};

const InfoField = ({ label, value }: InfoFieldProps) => {
  return (
    <div>
      <FieldLabel title={label} />
      <div className="whitespace-normal break-words text-text-400">{value}</div>
    </div>
  );
};

export default InfoField;
