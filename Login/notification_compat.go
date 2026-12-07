package main

// insertWorkspaceNotification preserves compatibility with review handlers
// from the earlier review-workflow patch while using the current notification
// writer implementation shared by Ethics, Dataset, and Budget workflows.
func insertWorkspaceNotification(writer workspaceNotificationWriter, userID, projectID int64, kind, message string) error {
	return notifyEthicsUser(writer, userID, projectID, kind, message)
}
