import { useEffect, useState } from 'react';
import { Form } from 'antd';

export default function useFormValid(form) {
  const values = Form.useWatch((value) => value, { form, preserve: true });
  const [checked, setChecked] = useState({ values: undefined, valid: false });
  useEffect(() => {
    let current = true;
    form.validateFields({ validateOnly: true }).then(
      () => { if (current) setChecked({ values, valid: true }); },
      (failure) => {
        if (failure.errorFields) {
          if (current) setChecked({ values, valid: false });
        } else throw failure;
      },
    );
    return () => { current = false; };
  }, [form, values]);
  return values !== undefined && checked.values === values && checked.valid;
}
