export async function toPivotResponse<T>(operation: () => Promise<T>) {
  try {
    const data = await operation()
    return { success: true, data }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function toPivotMessageResponse(
  operation: () => Promise<boolean>,
  successMessage: string,
  failureMessage: string
) {
  try {
    const success = await operation()
    return { success, message: success ? successMessage : failureMessage }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
