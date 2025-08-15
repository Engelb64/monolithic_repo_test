export const subsectionHeader =
  "<div style='display: flex;'> \
    <div style='font-size: 10px; line-height: 10px; padding-bottom: 8px; font-weight: bold; color: #606060;'>{{Data}}</div> \
    <div style='height: 5px; border-bottom: 1px dashed #E4E7ED; width: 100%; margin-left: 10px;'> </div> \
  </div>";

export const standardDiv = "<div style='line-height: 16px; padding-bottom: 8px'>{{Data}}</div> ";

export const bottomDiv = "<div style='line-height: 16px; padding-bottom: 16px'>{{Data}}</div>";

export const tableHead =
  "<thead> \
    <tr style='border-bottom: 1px solid #E4E7ED; border-top: 1px dashed #E4E7ED; font-size: 10px; line-height: 10px; color: #606060;'> \
      <th style='text-align: left; padding-top: 16px; padding-bottom: 4px; width: 171px;'>ITEM</th> \
      <th style='text-align: left; padding-top: 16px; padding-bottom: 4px; width: 93px'>UNIT PRICE</th> \
      <th style='text-align: left; padding-top: 16px; padding-bottom: 4px; width: 48px;'>{{Data}}</th> \
      <th style='text-align: right; padding-top: 16px;padding-bottom: 4px; width: 55px'>AMOUNT</th> \
    </tr> \
  </thead>";

export const tableItem =
  "<tr style=' line-height: 22px;'> \
    <td style='text-align: left'> \
      <p style='Margin-top:8px; line-height:16px;mso-line-height-rule:exactly;'>{{Description}}</p> \
    </td> \
    <td style='text-align: left'>{{Price}}</td> \
    <td style='text-align: left'>{{Qty}}</td> \
    <td style='text-align: right'>{{Amount}}</td> \
  </tr>";

export const headerHtml =
  "<Header> \
    <div style='background: #FEE29F; height: 36px ;display: flex; justify-content: space-between; padding: 0 8px; font-size: 14px;'> \
      <div style='float: left; line-height: 16px; margin: auto 0;'> \
        <img src={{zap}} style='height: 16px; width: 16px; float:left; padding-right: 4px;'> \
        <span>Auto-generated receipt</span> \
      </div> \
      <div style='line-height: 16px; margin: auto 0; float: right;'> \
        <img src={{check}} style='height: 16px; width: 16px; float:left; padding-right: 4px;'> \
        <span>IRS compliant</span> \
      </div> \
    </div> \
  </Header>";

export const paymentAmountLine =
  "<tr style=' line-height: 32px;'> \
    <td colspan='1' style='text-align: left;'>{{Name}}</td> \
    <td colspan='4' style='text-align: right'>{{Data}}</td> \
  </tr>";

export const paymentInfoLine =
  "  <tr style='line-height: 24px;'> \
  <td colspan='1' style='text-align: left'>{{Name}}</td> \
  <td colspan='4' style='text-align: right'>{{Data}}</td> \
</tr>";
